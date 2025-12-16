//! Password vault data structures and operations
//!
//! Manages the encrypted password vault including entries and persistence.

use crate::crypto::{self, CryptoError, EncryptedData, MasterKey, SALT_SIZE};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use thiserror::Error;
use uuid::Uuid;
use zeroize::{Zeroize, ZeroizeOnDrop};

/// Vault-specific errors
#[derive(Debug, Error)]
pub enum VaultError {
    #[error("Vault is locked")]
    Locked,
    #[error("Vault already exists")]
    AlreadyExists,
    #[error("Vault not found")]
    NotFound,
    #[error("Entry not found")]
    EntryNotFound,
    #[error("Invalid password")]
    InvalidPassword,
    #[error("Crypto error: {0}")]
    Crypto(#[from] CryptoError),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),
}

/// A single password vault entry
#[derive(Debug, Clone, Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct VaultEntry {
    pub id: String,
    pub site: String,
    pub username: String,
    pub password: String,
    pub notes: String,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Preview of a vault entry (without sensitive password)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EntryPreview {
    pub id: String,
    pub site: String,
    pub username: String,
    pub created_at: i64,
    pub updated_at: i64,
}

impl From<&VaultEntry> for EntryPreview {
    fn from(entry: &VaultEntry) -> Self {
        Self {
            id: entry.id.clone(),
            site: entry.site.clone(),
            username: entry.username.clone(),
            created_at: entry.created_at,
            updated_at: entry.updated_at,
        }
    }
}

/// New entry data from frontend
#[derive(Debug, Deserialize)]
pub struct NewEntry {
    pub site: String,
    pub username: String,
    pub password: String,
    pub notes: String,
}

/// The in-memory vault data structure
#[derive(Debug, Clone, Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct VaultData {
    pub entries: Vec<VaultEntry>,
    pub version: u32,
}

impl Default for VaultData {
    fn default() -> Self {
        Self {
            entries: Vec::new(),
            version: 1,
        }
    }
}

/// On-disk vault file format
#[derive(Debug, Serialize, Deserialize)]
pub struct VaultFile {
    /// Magic identifier
    pub magic: String,
    /// File format version
    pub format_version: u32,
    /// Salt for key derivation
    pub salt: [u8; SALT_SIZE],
    /// Verification data (encrypted known value)
    pub verification: EncryptedData,
    /// Encrypted vault data
    pub data: EncryptedData,
}

const VAULT_MAGIC: &str = "VAULTX";
const VAULT_FORMAT_VERSION: u32 = 1;
const VERIFICATION_PLAINTEXT: &[u8] = b"VAULTX_VERIFIED";

/// Create a new vault file
pub fn create_vault(path: &Path, password: &str) -> Result<(), VaultError> {
    if path.exists() {
        return Err(VaultError::AlreadyExists);
    }

    let salt = crypto::generate_salt();
    let key = crypto::derive_key(password, &salt)?;

    // Create verification data (encrypted known value for password verification)
    let verification = crypto::encrypt(&key, VERIFICATION_PLAINTEXT)?;

    // Create empty vault
    let vault_data = VaultData::default();
    let vault_json = serde_json::to_vec(&vault_data)?;
    let encrypted_data = crypto::encrypt(&key, &vault_json)?;

    let vault_file = VaultFile {
        magic: VAULT_MAGIC.to_string(),
        format_version: VAULT_FORMAT_VERSION,
        salt,
        verification,
        data: encrypted_data,
    };

    // Write to file
    let file_contents = serde_json::to_vec(&vault_file)?;
    fs::write(path, file_contents)?;

    Ok(())
}

/// Unlock and load an existing vault
pub fn unlock_vault(path: &Path, password: &str) -> Result<(VaultData, MasterKey), VaultError> {
    if !path.exists() {
        return Err(VaultError::NotFound);
    }

    let file_contents = fs::read(path)?;
    let vault_file: VaultFile = serde_json::from_slice(&file_contents)?;

    // Verify magic
    if vault_file.magic != VAULT_MAGIC {
        return Err(VaultError::NotFound);
    }

    // Derive key and verify password
    let key = crypto::derive_key(password, &vault_file.salt)?;

    // Verify password by decrypting verification data
    let verification_result = crypto::decrypt(&key, &vault_file.verification);
    if verification_result.is_err() || verification_result.unwrap() != VERIFICATION_PLAINTEXT {
        return Err(VaultError::InvalidPassword);
    }

    // Decrypt vault data
    let vault_json = crypto::decrypt(&key, &vault_file.data)?;
    let vault_data: VaultData = serde_json::from_slice(&vault_json)?;

    Ok((vault_data, key))
}

/// Save vault data to file
pub fn save_vault(path: &Path, vault: &VaultData, key: &MasterKey) -> Result<(), VaultError> {
    // Read existing file to preserve salt and verification
    let file_contents = fs::read(path)?;
    let mut vault_file: VaultFile = serde_json::from_slice(&file_contents)?;

    // Encrypt new vault data
    let vault_json = serde_json::to_vec(vault)?;
    vault_file.data = crypto::encrypt(key, &vault_json)?;

    // Write back
    let file_contents = serde_json::to_vec(&vault_file)?;
    fs::write(path, file_contents)?;

    Ok(())
}

/// Check if a vault file exists at the given path
pub fn vault_exists(path: &Path) -> bool {
    path.exists()
}

/// Get the salt from an existing vault (for re-keying)
pub fn get_vault_salt(path: &Path) -> Result<[u8; SALT_SIZE], VaultError> {
    let file_contents = fs::read(path)?;
    let vault_file: VaultFile = serde_json::from_slice(&file_contents)?;
    Ok(vault_file.salt)
}

/// Change the master password for a vault
pub fn change_password(
    path: &Path,
    old_password: &str,
    new_password: &str,
) -> Result<MasterKey, VaultError> {
    // Unlock with old password
    let (vault_data, _old_key) = unlock_vault(path, old_password)?;

    // Generate new salt and key
    let new_salt = crypto::generate_salt();
    let new_key = crypto::derive_key(new_password, &new_salt)?;

    // Create new verification data
    let verification = crypto::encrypt(&new_key, VERIFICATION_PLAINTEXT)?;

    // Encrypt vault data with new key
    let vault_json = serde_json::to_vec(&vault_data)?;
    let encrypted_data = crypto::encrypt(&new_key, &vault_json)?;

    let vault_file = VaultFile {
        magic: VAULT_MAGIC.to_string(),
        format_version: VAULT_FORMAT_VERSION,
        salt: new_salt,
        verification,
        data: encrypted_data,
    };

    // Write to file
    let file_contents = serde_json::to_vec(&vault_file)?;
    fs::write(path, file_contents)?;

    Ok(new_key)
}

impl VaultData {
    /// Add a new entry to the vault
    pub fn add_entry(&mut self, new_entry: NewEntry) -> VaultEntry {
        let now = chrono::Utc::now().timestamp();
        let entry = VaultEntry {
            id: Uuid::new_v4().to_string(),
            site: new_entry.site,
            username: new_entry.username,
            password: new_entry.password,
            notes: new_entry.notes,
            created_at: now,
            updated_at: now,
        };
        self.entries.push(entry.clone());
        entry
    }

    /// Update an existing entry
    pub fn update_entry(&mut self, updated: VaultEntry) -> Result<(), VaultError> {
        if let Some(entry) = self.entries.iter_mut().find(|e| e.id == updated.id) {
            entry.site = updated.site.clone();
            entry.username = updated.username.clone();
            entry.password = updated.password.clone();
            entry.notes = updated.notes.clone();
            entry.updated_at = chrono::Utc::now().timestamp();
            Ok(())
        } else {
            Err(VaultError::EntryNotFound)
        }
    }

    /// Delete an entry by ID
    pub fn delete_entry(&mut self, id: &str) -> Result<(), VaultError> {
        let initial_len = self.entries.len();
        self.entries.retain(|e| e.id != id);
        if self.entries.len() == initial_len {
            Err(VaultError::EntryNotFound)
        } else {
            Ok(())
        }
    }

    /// Get an entry by ID
    pub fn get_entry(&self, id: &str) -> Result<&VaultEntry, VaultError> {
        self.entries
            .iter()
            .find(|e| e.id == id)
            .ok_or(VaultError::EntryNotFound)
    }

    /// Get all entry previews
    pub fn get_previews(&self) -> Vec<EntryPreview> {
        self.entries.iter().map(EntryPreview::from).collect()
    }

    /// Search entries by site or username
    pub fn search(&self, query: &str) -> Vec<EntryPreview> {
        let query_lower = query.to_lowercase();
        self.entries
            .iter()
            .filter(|e| {
                e.site.to_lowercase().contains(&query_lower)
                    || e.username.to_lowercase().contains(&query_lower)
            })
            .map(EntryPreview::from)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_vault_create_and_unlock() {
        let dir = tempdir().unwrap();
        let vault_path = dir.path().join("test.vault");

        // Create vault
        create_vault(&vault_path, "test_password").unwrap();
        assert!(vault_path.exists());

        // Unlock vault
        let (vault_data, _key) = unlock_vault(&vault_path, "test_password").unwrap();
        assert!(vault_data.entries.is_empty());
    }

    #[test]
    fn test_wrong_password() {
        let dir = tempdir().unwrap();
        let vault_path = dir.path().join("test.vault");

        create_vault(&vault_path, "correct_password").unwrap();
        let result = unlock_vault(&vault_path, "wrong_password");
        assert!(matches!(result, Err(VaultError::InvalidPassword)));
    }

    #[test]
    fn test_add_and_get_entry() {
        let mut vault = VaultData::default();
        let new_entry = NewEntry {
            site: "example.com".to_string(),
            username: "user@example.com".to_string(),
            password: "secret123".to_string(),
            notes: "Test notes".to_string(),
        };

        let entry = vault.add_entry(new_entry);
        assert!(!entry.id.is_empty());

        let retrieved = vault.get_entry(&entry.id).unwrap();
        assert_eq!(retrieved.site, "example.com");
        assert_eq!(retrieved.password, "secret123");
    }
}
