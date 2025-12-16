//! Tauri IPC command handlers
//!
//! All commands for frontend-backend communication.

use crate::file_encrypt;
use crate::state::{
    check_password_strength, generate_password, AppState, PasswordOptions, PasswordStrength,
    Settings, VaultStatus,
};
use crate::vault::{self, EntryPreview, NewEntry, VaultEntry};
use std::time::Duration;
use tauri::{AppHandle, State};

/// Get vault status
#[tauri::command]
pub fn vault_status(state: State<'_, AppState>) -> VaultStatus {
    let vault_path = state.vault_path.lock().unwrap();
    VaultStatus {
        exists: vault_path.exists(),
        unlocked: state.is_unlocked(),
    }
}

/// Initialize a new vault with the given password
#[tauri::command]
pub fn vault_init(password: String, state: State<'_, AppState>) -> Result<(), String> {
    let vault_path = state.vault_path.lock().unwrap().clone();

    vault::create_vault(&vault_path, &password).map_err(|e| e.to_string())?;

    // Auto-unlock after creation
    let (vault_data, master_key) =
        vault::unlock_vault(&vault_path, &password).map_err(|e| e.to_string())?;

    *state.vault.lock().unwrap() = Some(vault_data);
    *state.master_key.lock().unwrap() = Some(master_key);
    state.touch();

    Ok(())
}

/// Unlock an existing vault
#[tauri::command]
pub fn vault_unlock(password: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = state.vault_path.lock().unwrap().clone();

    match vault::unlock_vault(&vault_path, &password) {
        Ok((vault_data, master_key)) => {
            *state.vault.lock().unwrap() = Some(vault_data);
            *state.master_key.lock().unwrap() = Some(master_key);
            state.touch();
            Ok(true)
        }
        Err(vault::VaultError::InvalidPassword) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

/// Lock the vault
#[tauri::command]
pub fn vault_lock(state: State<'_, AppState>) -> Result<(), String> {
    state.lock();
    Ok(())
}

/// Add a new entry to the vault
#[tauri::command]
pub fn entry_add(entry: NewEntry, state: State<'_, AppState>) -> Result<VaultEntry, String> {
    state.touch();

    let mut vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_mut().ok_or("Vault is locked")?;

    let new_entry = vault.add_entry(entry);

    // Save to disk
    let vault_path = state.vault_path.lock().unwrap().clone();
    let key_guard = state.master_key.lock().unwrap();
    let key = key_guard.as_ref().ok_or("No master key")?;

    vault::save_vault(&vault_path, vault, key).map_err(|e| e.to_string())?;

    Ok(new_entry)
}

/// List all entries (previews only)
#[tauri::command]
pub fn entry_list(state: State<'_, AppState>) -> Result<Vec<EntryPreview>, String> {
    state.touch();

    let vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_ref().ok_or("Vault is locked")?;

    Ok(vault.get_previews())
}

/// Search entries
#[tauri::command]
pub fn entry_search(
    query: String,
    state: State<'_, AppState>,
) -> Result<Vec<EntryPreview>, String> {
    state.touch();

    let vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_ref().ok_or("Vault is locked")?;

    Ok(vault.search(&query))
}

/// Get a single entry by ID (includes password)
#[tauri::command]
pub fn entry_get(id: String, state: State<'_, AppState>) -> Result<VaultEntry, String> {
    state.touch();

    let vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_ref().ok_or("Vault is locked")?;

    vault.get_entry(&id).cloned().map_err(|e| e.to_string())
}

/// Update an existing entry
#[tauri::command]
pub fn entry_update(entry: VaultEntry, state: State<'_, AppState>) -> Result<(), String> {
    state.touch();

    let mut vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_mut().ok_or("Vault is locked")?;

    vault.update_entry(entry).map_err(|e| e.to_string())?;

    // Save to disk
    let vault_path = state.vault_path.lock().unwrap().clone();
    let key_guard = state.master_key.lock().unwrap();
    let key = key_guard.as_ref().ok_or("No master key")?;

    vault::save_vault(&vault_path, vault, key).map_err(|e| e.to_string())?;

    Ok(())
}

/// Delete an entry
#[tauri::command]
pub fn entry_delete(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.touch();

    let mut vault_guard = state.vault.lock().unwrap();
    let vault = vault_guard.as_mut().ok_or("Vault is locked")?;

    vault.delete_entry(&id).map_err(|e| e.to_string())?;

    // Save to disk
    let vault_path = state.vault_path.lock().unwrap().clone();
    let key_guard = state.master_key.lock().unwrap();
    let key = key_guard.as_ref().ok_or("No master key")?;

    vault::save_vault(&vault_path, vault, key).map_err(|e| e.to_string())?;

    Ok(())
}

/// Encrypt a file
#[tauri::command]
pub async fn file_encrypt_cmd(source: String, password: String) -> Result<String, String> {
    let source_path = std::path::Path::new(&source);
    let dest_path = file_encrypt::get_encrypted_path(source_path);

    file_encrypt::encrypt_file(source_path, &dest_path, &password).map_err(|e| e.to_string())?;

    Ok(dest_path.to_string_lossy().to_string())
}

/// Decrypt a file
#[tauri::command]
pub async fn file_decrypt_cmd(source: String, password: String) -> Result<String, String> {
    let source_path = std::path::Path::new(&source);
    let dest_path = file_encrypt::get_decrypted_path(source_path);

    file_encrypt::decrypt_file(source_path, &dest_path, &password).map_err(|e| e.to_string())?;

    Ok(dest_path.to_string_lossy().to_string())
}

/// Copy to clipboard with auto-clear
#[tauri::command]
pub async fn copy_to_clipboard(
    app: AppHandle,
    text: String,
    timeout_seconds: Option<u32>,
) -> Result<(), String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;

    // Write to clipboard
    app.clipboard()
        .write_text(&text)
        .map_err(|e| e.to_string())?;

    // Schedule clear
    let timeout = timeout_seconds.unwrap_or(30);
    let app_clone = app.clone();
    let text_clone = text.clone();

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(timeout as u64)).await;

        // Only clear if clipboard still contains our text
        if let Ok(current) = app_clone.clipboard().read_text() {
            if current == text_clone {
                let _ = app_clone.clipboard().write_text("");
            }
        }
    });

    Ok(())
}

/// Get settings
#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

/// Update settings
#[tauri::command]
pub fn update_settings(settings: Settings, state: State<'_, AppState>) -> Result<(), String> {
    *state.settings.lock().unwrap() = settings;
    Ok(())
}

/// Generate a random password
#[tauri::command]
pub fn generate_password_cmd(options: Option<PasswordOptions>) -> String {
    generate_password(options.unwrap_or_default())
}

/// Check password strength
#[tauri::command]
pub fn check_password_strength_cmd(password: String) -> PasswordStrength {
    check_password_strength(&password)
}

/// Change master password
#[tauri::command]
pub fn change_master_password(
    old_password: String,
    new_password: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let vault_path = state.vault_path.lock().unwrap().clone();

    let new_key = vault::change_password(&vault_path, &old_password, &new_password)
        .map_err(|e| e.to_string())?;

    // Update state with new key
    *state.master_key.lock().unwrap() = Some(new_key);
    state.touch();

    Ok(())
}
