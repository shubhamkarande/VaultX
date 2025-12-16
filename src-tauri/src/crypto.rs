//! Core cryptographic operations for VaultX
//! 
//! Provides Argon2id key derivation and AES-256-GCM authenticated encryption.
//! All sensitive data implements Zeroize for secure memory handling.

use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Nonce,
};
use argon2::{Algorithm, Argon2, Params, Version};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use zeroize::{Zeroize, ZeroizeOnDrop};

/// Cryptographic errors
#[derive(Debug, Error)]
pub enum CryptoError {
    #[error("Key derivation failed")]
    KeyDerivation,
    #[error("Encryption failed")]
    Encryption,
    #[error("Decryption failed - wrong password or corrupted data")]
    Decryption,
    #[error("Invalid salt length")]
    InvalidSalt,
    #[error("Invalid nonce length")]
    InvalidNonce,
}

/// A 256-bit master key derived from the user's password
/// Automatically zeroed from memory when dropped
#[derive(Zeroize, ZeroizeOnDrop)]
pub struct MasterKey([u8; 32]);

impl MasterKey {
    /// Create a new master key from raw bytes
    pub fn from_bytes(bytes: [u8; 32]) -> Self {
        Self(bytes)
    }

    /// Get a reference to the key bytes
    pub fn as_bytes(&self) -> &[u8; 32] {
        &self.0
    }
}

/// Encrypted data with nonce for AES-GCM
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct EncryptedData {
    /// 96-bit nonce (12 bytes)
    pub nonce: [u8; 12],
    /// Ciphertext with appended authentication tag (16 bytes)
    pub ciphertext: Vec<u8>,
}

/// Argon2id parameters for key derivation
/// Using OWASP recommendations: m=65536 KiB, t=3, p=4
const ARGON2_MEMORY_COST: u32 = 65536; // 64 MiB
const ARGON2_TIME_COST: u32 = 3;
const ARGON2_PARALLELISM: u32 = 4;
const ARGON2_OUTPUT_LEN: usize = 32;

/// Salt size in bytes
pub const SALT_SIZE: usize = 32;

/// Generate a cryptographically secure random salt
pub fn generate_salt() -> [u8; SALT_SIZE] {
    let mut salt = [0u8; SALT_SIZE];
    OsRng.fill_bytes(&mut salt);
    salt
}

/// Derive a master key from a password using Argon2id
/// 
/// # Arguments
/// * `password` - The user's master password
/// * `salt` - A unique 32-byte salt (must be stored with the vault)
/// 
/// # Returns
/// A MasterKey that is automatically zeroed when dropped
pub fn derive_key(password: &str, salt: &[u8; SALT_SIZE]) -> Result<MasterKey, CryptoError> {
    let params = Params::new(
        ARGON2_MEMORY_COST,
        ARGON2_TIME_COST,
        ARGON2_PARALLELISM,
        Some(ARGON2_OUTPUT_LEN),
    )
    .map_err(|_| CryptoError::KeyDerivation)?;

    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    let mut key = [0u8; 32];
    argon2
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|_| CryptoError::KeyDerivation)?;

    Ok(MasterKey(key))
}

/// Encrypt plaintext using AES-256-GCM
/// 
/// # Arguments
/// * `key` - The master key for encryption
/// * `plaintext` - Data to encrypt
/// 
/// # Returns
/// EncryptedData containing the nonce and ciphertext with auth tag
pub fn encrypt(key: &MasterKey, plaintext: &[u8]) -> Result<EncryptedData, CryptoError> {
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes())
        .map_err(|_| CryptoError::Encryption)?;

    // Generate random nonce
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| CryptoError::Encryption)?;

    Ok(EncryptedData {
        nonce: nonce_bytes,
        ciphertext,
    })
}

/// Decrypt ciphertext using AES-256-GCM
/// 
/// # Arguments
/// * `key` - The master key for decryption
/// * `encrypted` - The encrypted data with nonce
/// 
/// # Returns
/// The original plaintext if decryption and authentication succeed
pub fn decrypt(key: &MasterKey, encrypted: &EncryptedData) -> Result<Vec<u8>, CryptoError> {
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes())
        .map_err(|_| CryptoError::Decryption)?;

    let nonce = Nonce::from_slice(&encrypted.nonce);

    cipher
        .decrypt(nonce, encrypted.ciphertext.as_ref())
        .map_err(|_| CryptoError::Decryption)
}

/// Verify a password by attempting to derive the key and decrypt verification data
pub fn verify_password(
    password: &str,
    salt: &[u8; SALT_SIZE],
    verification_data: &EncryptedData,
) -> bool {
    match derive_key(password, salt) {
        Ok(key) => decrypt(&key, verification_data).is_ok(),
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_key_derivation() {
        let password = "test_password_123";
        let salt = generate_salt();
        let key = derive_key(password, &salt).unwrap();
        assert_eq!(key.as_bytes().len(), 32);
    }

    #[test]
    fn test_encrypt_decrypt_roundtrip() {
        let password = "secure_password";
        let salt = generate_salt();
        let key = derive_key(password, &salt).unwrap();

        let plaintext = b"Hello, VaultX!";
        let encrypted = encrypt(&key, plaintext).unwrap();
        let decrypted = decrypt(&key, &encrypted).unwrap();

        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_wrong_password_fails() {
        let salt = generate_salt();
        let key1 = derive_key("correct_password", &salt).unwrap();
        let key2 = derive_key("wrong_password", &salt).unwrap();

        let plaintext = b"Secret data";
        let encrypted = encrypt(&key1, plaintext).unwrap();
        
        assert!(decrypt(&key2, &encrypted).is_err());
    }

    #[test]
    fn test_different_salts_produce_different_keys() {
        let password = "same_password";
        let salt1 = generate_salt();
        let salt2 = generate_salt();

        let key1 = derive_key(password, &salt1).unwrap();
        let key2 = derive_key(password, &salt2).unwrap();

        assert_ne!(key1.as_bytes(), key2.as_bytes());
    }
}
