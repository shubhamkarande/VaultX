//! Application state management
//!
//! Thread-safe state for vault, settings, and activity tracking.

use crate::crypto::MasterKey;
use crate::vault::VaultData;
use rand::prelude::IteratorRandom;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;

/// Application settings
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    /// Clipboard auto-clear timeout in seconds (default: 30)
    #[serde(rename = "clipboardTimeoutSeconds")]
    pub clipboard_timeout_seconds: u32,
    /// Auto-lock timeout in seconds (default: 300 = 5 minutes)
    #[serde(rename = "autoLockSeconds")]
    pub auto_lock_seconds: u32,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            clipboard_timeout_seconds: 30,
            auto_lock_seconds: 300,
        }
    }
}

/// Vault status for frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultStatus {
    pub exists: bool,
    pub unlocked: bool,
}

/// Password generation options
#[derive(Debug, Clone, Deserialize)]
pub struct PasswordOptions {
    pub length: u32,
    pub uppercase: bool,
    pub lowercase: bool,
    pub numbers: bool,
    pub symbols: bool,
}

impl Default for PasswordOptions {
    fn default() -> Self {
        Self {
            length: 16,
            uppercase: true,
            lowercase: true,
            numbers: true,
            symbols: true,
        }
    }
}

/// Password strength result
#[derive(Debug, Clone, Serialize)]
pub struct PasswordStrength {
    pub score: u32,       // 0-4 (weak to very strong)
    pub feedback: String, // Human-readable feedback
}

/// Main application state
/// All fields are wrapped in Mutex for thread-safe access
pub struct AppState {
    /// The decrypted vault data (None if locked)
    pub vault: Mutex<Option<VaultData>>,
    /// The master key (None if locked, zeroized on lock)
    pub master_key: Mutex<Option<MasterKey>>,
    /// Path to the vault file
    pub vault_path: Mutex<PathBuf>,
    /// Last user activity timestamp
    pub last_activity: Mutex<Instant>,
    /// Application settings
    pub settings: Mutex<Settings>,
}

impl AppState {
    /// Create new application state with default vault path
    pub fn new() -> Self {
        let vault_path = get_default_vault_path();

        Self {
            vault: Mutex::new(None),
            master_key: Mutex::new(None),
            vault_path: Mutex::new(vault_path),
            last_activity: Mutex::new(Instant::now()),
            settings: Mutex::new(Settings::default()),
        }
    }

    /// Check if the vault is currently unlocked
    pub fn is_unlocked(&self) -> bool {
        self.vault.lock().unwrap().is_some()
    }

    /// Update last activity timestamp
    pub fn touch(&self) {
        *self.last_activity.lock().unwrap() = Instant::now();
    }

    /// Check if auto-lock timeout has expired
    pub fn should_auto_lock(&self) -> bool {
        let settings = self.settings.lock().unwrap();
        let last = *self.last_activity.lock().unwrap();
        last.elapsed().as_secs() >= settings.auto_lock_seconds as u64
    }

    /// Lock the vault and clear sensitive data
    pub fn lock(&self) {
        *self.vault.lock().unwrap() = None;
        *self.master_key.lock().unwrap() = None;
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

/// Get the default vault file path
fn get_default_vault_path() -> PathBuf {
    // Use app data directory
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    let app_dir = base.join("VaultX");

    // Ensure directory exists
    if !app_dir.exists() {
        let _ = std::fs::create_dir_all(&app_dir);
    }

    app_dir.join("vault.vaultx")
}

/// Generate a random password
pub fn generate_password(options: PasswordOptions) -> String {
    use rand::seq::SliceRandom;
    use rand::Rng;

    let mut chars: Vec<char> = Vec::new();

    if options.uppercase {
        chars.extend('A'..='Z');
    }
    if options.lowercase {
        chars.extend('a'..='z');
    }
    if options.numbers {
        chars.extend('0'..='9');
    }
    if options.symbols {
        chars.extend("!@#$%^&*()-_=+[]{}|;:,.<>?".chars());
    }

    if chars.is_empty() {
        chars.extend('a'..='z');
    }

    let mut rng = rand::thread_rng();
    let password: String = (0..options.length)
        .map(|_| *chars.choose(&mut rng).unwrap())
        .collect();

    // Ensure at least one character from each enabled category
    let mut result: Vec<char> = password.chars().collect();
    let mut insert_idx = 0;

    if options.uppercase && !result.iter().any(|c| c.is_ascii_uppercase()) {
        result[insert_idx] = rng.gen_range('A'..='Z');
        insert_idx = (insert_idx + 1) % result.len();
    }
    if options.lowercase && !result.iter().any(|c| c.is_ascii_lowercase()) {
        result[insert_idx] = rng.gen_range('a'..='z');
        insert_idx = (insert_idx + 1) % result.len();
    }
    if options.numbers && !result.iter().any(|c| c.is_ascii_digit()) {
        result[insert_idx] = rng.gen_range('0'..='9');
        insert_idx = (insert_idx + 1) % result.len();
    }
    if options.symbols {
        let symbols = "!@#$%^&*()-_=+[]{}|;:,.<>?";
        if !result.iter().any(|c| symbols.contains(*c)) {
            result[insert_idx] = symbols.chars().choose(&mut rng).unwrap();
        }
    }

    result.into_iter().collect()
}

/// Check password strength
pub fn check_password_strength(password: &str) -> PasswordStrength {
    let mut score: u32 = 0;
    let mut feedback_items: Vec<&str> = Vec::new();

    // Length checks
    let len = password.len();
    if len >= 8 {
        score += 1;
    } else {
        feedback_items.push("Use at least 8 characters");
    }
    if len >= 12 {
        score += 1;
    }
    if len >= 16 {
        score += 1;
    }

    // Character variety
    let has_upper = password.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = password.chars().any(|c| c.is_ascii_lowercase());
    let has_digit = password.chars().any(|c| c.is_ascii_digit());
    let has_symbol = password.chars().any(|c| !c.is_alphanumeric());

    let variety = [has_upper, has_lower, has_digit, has_symbol]
        .iter()
        .filter(|&&x| x)
        .count();

    if variety >= 3 {
        score += 1;
    }
    if variety == 4 {
        score += 1;
    }

    if !has_upper {
        feedback_items.push("Add uppercase letters");
    }
    if !has_lower {
        feedback_items.push("Add lowercase letters");
    }
    if !has_digit {
        feedback_items.push("Add numbers");
    }
    if !has_symbol {
        feedback_items.push("Add symbols");
    }

    // Cap score at 4
    score = score.min(4);

    let feedback = if feedback_items.is_empty() {
        match score {
            4 => "Excellent password!".to_string(),
            3 => "Strong password".to_string(),
            _ => "Good password".to_string(),
        }
    } else {
        feedback_items.join(". ")
    };

    PasswordStrength { score, feedback }
}
