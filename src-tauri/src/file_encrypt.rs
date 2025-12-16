//! File and folder encryption module
//!
//! Provides streaming encryption/decryption for large files using AES-256-GCM.

use crate::crypto::{self, CryptoError, SALT_SIZE};
use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Nonce,
};
use rand::RngCore;
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;
use thiserror::Error;

/// File encryption errors
#[derive(Debug, Error)]
pub enum FileEncryptError {
    #[error("Source file not found")]
    SourceNotFound,
    #[error("Destination already exists")]
    DestinationExists,
    #[error("Invalid file format")]
    InvalidFormat,
    #[error("Wrong password or corrupted file")]
    DecryptionFailed,
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Crypto error: {0}")]
    Crypto(#[from] CryptoError),
}

/// VaultX encrypted file extension
pub const VAULTX_EXTENSION: &str = ".vaultx";

/// Magic bytes for file identification
const FILE_MAGIC: &[u8; 6] = b"VAULTX";

/// File format version
const FILE_VERSION: u8 = 1;

/// Chunk size for streaming encryption (64 KB)
const CHUNK_SIZE: usize = 65536;

/// File header structure
/// Layout: MAGIC (6) + VERSION (1) + SALT (32) = 39 bytes
struct FileHeader {
    salt: [u8; SALT_SIZE],
}

impl FileHeader {
    fn write<W: Write>(&self, writer: &mut W) -> std::io::Result<()> {
        writer.write_all(FILE_MAGIC)?;
        writer.write_all(&[FILE_VERSION])?;
        writer.write_all(&self.salt)?;
        Ok(())
    }

    fn read<R: Read>(reader: &mut R) -> Result<Self, FileEncryptError> {
        let mut magic = [0u8; 6];
        reader.read_exact(&mut magic)?;
        if &magic != FILE_MAGIC {
            return Err(FileEncryptError::InvalidFormat);
        }

        let mut version = [0u8; 1];
        reader.read_exact(&mut version)?;
        if version[0] != FILE_VERSION {
            return Err(FileEncryptError::InvalidFormat);
        }

        let mut salt = [0u8; SALT_SIZE];
        reader.read_exact(&mut salt)?;

        Ok(Self { salt })
    }
}

/// Encrypt a file with the given password
///
/// Each chunk is encrypted with a unique nonce derived from chunk index.
/// Format: HEADER + [NONCE(12) + ENCRYPTED_CHUNK + TAG(16)]...
pub fn encrypt_file(source: &Path, dest: &Path, password: &str) -> Result<(), FileEncryptError> {
    if !source.exists() {
        return Err(FileEncryptError::SourceNotFound);
    }

    if dest.exists() {
        return Err(FileEncryptError::DestinationExists);
    }

    // Generate salt and derive key
    let salt = crypto::generate_salt();
    let key = crypto::derive_key(password, &salt)?;

    // Open files
    let source_file = File::open(source)?;
    let dest_file = File::create(dest)?;
    let mut reader = BufReader::new(source_file);
    let mut writer = BufWriter::new(dest_file);

    // Write header
    let header = FileHeader { salt };
    header.write(&mut writer)?;

    // Create cipher
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes()).map_err(|_| CryptoError::Encryption)?;

    // Encrypt chunks
    let mut buffer = vec![0u8; CHUNK_SIZE];
    let mut chunk_index: u64 = 0;

    loop {
        let bytes_read = reader.read(&mut buffer)?;
        if bytes_read == 0 {
            break;
        }

        // Generate nonce from chunk index
        let mut nonce_bytes = [0u8; 12];
        OsRng.fill_bytes(&mut nonce_bytes[..4]); // Random prefix
        nonce_bytes[4..12].copy_from_slice(&chunk_index.to_le_bytes());
        let nonce = Nonce::from_slice(&nonce_bytes);

        // Encrypt chunk
        let ciphertext = cipher
            .encrypt(nonce, &buffer[..bytes_read])
            .map_err(|_| CryptoError::Encryption)?;

        // Write nonce + ciphertext
        writer.write_all(&nonce_bytes)?;
        writer.write_all(&ciphertext)?;

        chunk_index += 1;
    }

    writer.flush()?;
    Ok(())
}

/// Decrypt a file with the given password
pub fn decrypt_file(source: &Path, dest: &Path, password: &str) -> Result<(), FileEncryptError> {
    if !source.exists() {
        return Err(FileEncryptError::SourceNotFound);
    }

    if dest.exists() {
        return Err(FileEncryptError::DestinationExists);
    }

    // Open source file
    let source_file = File::open(source)?;
    let mut reader = BufReader::new(source_file);

    // Read header
    let header = FileHeader::read(&mut reader)?;

    // Derive key
    let key = crypto::derive_key(password, &header.salt)?;

    // Create cipher
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes()).map_err(|_| CryptoError::Decryption)?;

    // Open destination file
    let dest_file = File::create(dest)?;
    let mut writer = BufWriter::new(dest_file);

    // Decrypt chunks
    // Each chunk: NONCE(12) + CIPHERTEXT + TAG(16)
    // Max encrypted chunk size = CHUNK_SIZE + 16 (tag)
    let encrypted_chunk_size = CHUNK_SIZE + 16;
    let mut nonce_bytes = [0u8; 12];
    let mut encrypted_buffer = vec![0u8; encrypted_chunk_size];

    loop {
        // Read nonce
        match reader.read_exact(&mut nonce_bytes) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => break,
            Err(e) => return Err(e.into()),
        }

        // Read encrypted chunk (variable size due to last chunk)
        let mut bytes_read = 0;
        loop {
            match reader.read(&mut encrypted_buffer[bytes_read..]) {
                Ok(0) => break,
                Ok(n) => {
                    bytes_read += n;
                    // Check if we've read a complete chunk or reached a nonce boundary
                    if bytes_read >= 12 {
                        // Peek ahead to check if this might be a nonce
                        // For now, assume chunk boundaries at encrypted_chunk_size
                        if bytes_read >= encrypted_chunk_size {
                            break;
                        }
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => break,
                Err(e) => return Err(e.into()),
            }
        }

        if bytes_read == 0 {
            break;
        }

        // Decrypt chunk
        let nonce = Nonce::from_slice(&nonce_bytes);
        let plaintext = cipher
            .decrypt(nonce, &encrypted_buffer[..bytes_read])
            .map_err(|_| FileEncryptError::DecryptionFailed)?;

        writer.write_all(&plaintext)?;
    }

    writer.flush()?;
    Ok(())
}

/// Get the suggested output path for encryption
pub fn get_encrypted_path(source: &Path) -> std::path::PathBuf {
    let mut dest = source.to_path_buf();
    let file_name = source.file_name().unwrap_or_default().to_string_lossy();
    dest.set_file_name(format!("{}{}", file_name, VAULTX_EXTENSION));
    dest
}

/// Get the suggested output path for decryption
pub fn get_decrypted_path(source: &Path) -> std::path::PathBuf {
    let file_name = source.file_name().unwrap_or_default().to_string_lossy();
    let new_name = file_name
        .strip_suffix(VAULTX_EXTENSION)
        .unwrap_or(&file_name);
    let mut dest = source.to_path_buf();
    dest.set_file_name(new_name);

    // If names are the same, add "_decrypted" suffix
    if dest == source {
        let stem = source.file_stem().unwrap_or_default().to_string_lossy();
        let ext = source
            .extension()
            .map(|e| e.to_string_lossy())
            .unwrap_or_default();
        if ext.is_empty() {
            dest.set_file_name(format!("{}_decrypted", stem));
        } else {
            dest.set_file_name(format!("{}_decrypted.{}", stem, ext));
        }
    }

    dest
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_encrypt_decrypt_file() {
        let dir = tempdir().unwrap();
        let source = dir.path().join("test.txt");
        let encrypted = dir.path().join("test.txt.vaultx");
        let decrypted = dir.path().join("test_decrypted.txt");

        // Create test file
        fs::write(&source, "Hello, VaultX! This is a test file.").unwrap();

        // Encrypt
        encrypt_file(&source, &encrypted, "password123").unwrap();
        assert!(encrypted.exists());

        // Decrypt
        decrypt_file(&encrypted, &decrypted, "password123").unwrap();
        assert!(decrypted.exists());

        // Verify content
        let original = fs::read_to_string(&source).unwrap();
        let restored = fs::read_to_string(&decrypted).unwrap();
        assert_eq!(original, restored);
    }

    #[test]
    fn test_wrong_password_decryption() {
        let dir = tempdir().unwrap();
        let source = dir.path().join("test.txt");
        let encrypted = dir.path().join("test.txt.vaultx");
        let decrypted = dir.path().join("test_decrypted.txt");

        fs::write(&source, "Secret content").unwrap();
        encrypt_file(&source, &encrypted, "correct_pass").unwrap();

        let result = decrypt_file(&encrypted, &decrypted, "wrong_pass");
        assert!(result.is_err());
    }
}
