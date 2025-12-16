import { invoke } from '@tauri-apps/api/core';

// Types
export interface VaultEntry {
    id: string;
    site: string;
    username: string;
    password: string;
    notes: string;
    created_at: number;
    updated_at: number;
}

export interface EntryPreview {
    id: string;
    site: string;
    username: string;
    created_at: number;
    updated_at: number;
}

export interface NewEntry {
    site: string;
    username: string;
    password: string;
    notes: string;
}

export interface VaultStatus {
    exists: boolean;
    unlocked: boolean;
}

export interface Settings {
    clipboardTimeoutSeconds: number;
    autoLockSeconds: number;
}

export interface PasswordOptions {
    length: number;
    uppercase: boolean;
    lowercase: boolean;
    numbers: boolean;
    symbols: boolean;
}

export interface PasswordStrength {
    score: number;
    feedback: string;
}

// Vault Service
export const vaultService = {
    status: () => invoke<VaultStatus>('vault_status'),
    init: (password: string) => invoke<void>('vault_init', { password }),
    unlock: (password: string) => invoke<boolean>('vault_unlock', { password }),
    lock: () => invoke<void>('vault_lock'),
};

// Entry Service
export const entryService = {
    add: (entry: NewEntry) => invoke<VaultEntry>('entry_add', { entry }),
    list: () => invoke<EntryPreview[]>('entry_list'),
    search: (query: string) => invoke<EntryPreview[]>('entry_search', { query }),
    get: (id: string) => invoke<VaultEntry>('entry_get', { id }),
    update: (entry: VaultEntry) => invoke<void>('entry_update', { entry }),
    delete: (id: string) => invoke<void>('entry_delete', { id }),
};

// File Encryption Service
export const fileService = {
    encrypt: (source: string, password: string) =>
        invoke<string>('file_encrypt_cmd', { source, password }),
    decrypt: (source: string, password: string) =>
        invoke<string>('file_decrypt_cmd', { source, password }),
};

// Clipboard Service
export const clipboardService = {
    copy: (text: string, timeoutSeconds?: number) =>
        invoke<void>('copy_to_clipboard', { text, timeoutSeconds }),
};

// Settings Service
export const settingsService = {
    get: () => invoke<Settings>('get_settings'),
    update: (settings: Settings) => invoke<void>('update_settings', { settings }),
};

// Password Service
export const passwordService = {
    generate: (options?: PasswordOptions) =>
        invoke<string>('generate_password_cmd', { options }),
    checkStrength: (password: string) =>
        invoke<PasswordStrength>('check_password_strength_cmd', { password }),
    changeMaster: (oldPassword: string, newPassword: string) =>
        invoke<void>('change_master_password', { oldPassword, newPassword }),
};
