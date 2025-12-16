//! VaultX - Secure File Encryption & Password Vault
//!
//! A zero-knowledge desktop application for secure password management
//! and file encryption using Argon2id + AES-256-GCM.

mod commands;
mod crypto;
mod file_encrypt;
mod state;
mod vault;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::vault_status,
            commands::vault_init,
            commands::vault_unlock,
            commands::vault_lock,
            commands::entry_add,
            commands::entry_list,
            commands::entry_search,
            commands::entry_get,
            commands::entry_update,
            commands::entry_delete,
            commands::file_encrypt_cmd,
            commands::file_decrypt_cmd,
            commands::copy_to_clipboard,
            commands::get_settings,
            commands::update_settings,
            commands::generate_password_cmd,
            commands::check_password_strength_cmd,
            commands::change_master_password,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VaultX");
}
