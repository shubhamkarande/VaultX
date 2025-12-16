import { useState, useEffect } from 'react';
import { settingsService, passwordService, entryService, Settings } from '../services/tauri';
import { useTheme } from '../hooks/useTheme';
import { save } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';

export function SettingsView() {
    const { theme, toggleTheme } = useTheme();
    const [settings, setSettings] = useState<Settings | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Password change
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [changingPassword, setChangingPassword] = useState(false);

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const s = await settingsService.get();
            setSettings(s);
        } catch (e) {
            setError(String(e));
        } finally {
            setLoading(false);
        }
    };

    const handleSaveSettings = async () => {
        if (!settings) return;
        setSaving(true);
        setError(null);
        setSuccess(null);

        try {
            await settingsService.update(settings);
            setSuccess('Settings saved successfully');
        } catch (e) {
            setError(String(e));
        } finally {
            setSaving(false);
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();

        if (newPassword !== confirmNewPassword) {
            setError('New passwords do not match');
            return;
        }
        if (newPassword.length < 8) {
            setError('New password must be at least 8 characters');
            return;
        }

        setChangingPassword(true);
        setError(null);
        setSuccess(null);

        try {
            await passwordService.changeMaster(oldPassword, newPassword);
            setSuccess('Master password changed successfully');
            setOldPassword('');
            setNewPassword('');
            setConfirmNewPassword('');
        } catch (e) {
            setError(String(e));
        } finally {
            setChangingPassword(false);
        }
    };

    const handleExportVault = async () => {
        setExporting(true);
        setError(null);
        setSuccess(null);

        try {
            // Get all entries (previews, passwords are hidden)
            const entries = await entryService.list();

            // Export as JSON (without passwords for security)
            const exportData = {
                exportedAt: new Date().toISOString(),
                version: '1.0.0',
                entriesCount: entries.length,
                entries: entries.map(e => ({
                    site: e.site,
                    username: e.username,
                    createdAt: new Date(e.created_at * 1000).toISOString(),
                    updatedAt: new Date(e.updated_at * 1000).toISOString(),
                    // Note: Passwords are NOT included for security
                })),
                note: 'Passwords are not included in this export for security. To export with passwords, use the encrypted vault file directly.',
            };

            const filePath = await save({
                filters: [{ name: 'JSON', extensions: ['json'] }],
                defaultPath: `vaultx-export-${new Date().toISOString().split('T')[0]}.json`,
            });

            if (filePath) {
                await writeTextFile(filePath, JSON.stringify(exportData, null, 2));
                setSuccess(`Vault exported to ${filePath}`);
            }
        } catch (e) {
            setError(String(e));
        } finally {
            setExporting(false);
        }
    };

    if (loading) {
        return (
            <div style={{ padding: '2rem', textAlign: 'center' }}>
                <div className="spinner" style={{ margin: '0 auto' }} />
            </div>
        );
    }

    return (
        <div style={{ padding: '1.5rem', maxWidth: '600px' }}>
            {/* Header */}
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 className="font-semibold text-xl">Settings</h1>
                <p className="text-secondary text-sm mt-1">
                    Configure VaultX to your preferences
                </p>
            </div>

            {/* Success/Error Messages */}
            {success && (
                <div className="card" style={{ padding: '1rem', marginBottom: '1rem', background: 'rgba(16, 185, 129, 0.1)', borderColor: 'var(--color-success)' }}>
                    <p className="text-success">{success}</p>
                </div>
            )}
            {error && (
                <div className="card" style={{ padding: '1rem', marginBottom: '1rem', background: 'rgba(239, 68, 68, 0.1)', borderColor: 'var(--color-danger)' }}>
                    <p className="text-danger">{error}</p>
                </div>
            )}

            {/* Appearance Settings */}
            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                <h2 className="font-semibold mb-4">Appearance</h2>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                        <p className="font-medium">Theme</p>
                        <p className="text-muted text-xs">Switch between dark and light mode</p>
                    </div>
                    <button
                        className="btn btn-secondary"
                        onClick={toggleTheme}
                        style={{ minWidth: '100px' }}
                    >
                        {theme === 'dark' ? (
                            <>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="12" cy="12" r="5" />
                                    <line x1="12" y1="1" x2="12" y2="3" />
                                    <line x1="12" y1="21" x2="12" y2="23" />
                                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                                    <line x1="1" y1="12" x2="3" y2="12" />
                                    <line x1="21" y1="12" x2="23" y2="12" />
                                    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                                    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                                </svg>
                                Light
                            </>
                        ) : (
                            <>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                                </svg>
                                Dark
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Security Settings */}
            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                <h2 className="font-semibold mb-4">Security</h2>

                <div className="form-group">
                    <label className="form-label">Clipboard Auto-Clear (seconds)</label>
                    <input
                        type="number"
                        className="input"
                        value={settings?.clipboardTimeoutSeconds ?? 30}
                        onChange={(e) => setSettings(s => s ? { ...s, clipboardTimeoutSeconds: parseInt(e.target.value) || 30 } : null)}
                        min={5}
                        max={300}
                    />
                    <p className="text-muted text-xs mt-1">
                        Copied passwords will be cleared from clipboard after this time
                    </p>
                </div>

                <div className="form-group mb-0">
                    <label className="form-label">Auto-Lock Timeout (seconds)</label>
                    <input
                        type="number"
                        className="input"
                        value={settings?.autoLockSeconds ?? 300}
                        onChange={(e) => setSettings(s => s ? { ...s, autoLockSeconds: parseInt(e.target.value) || 300 } : null)}
                        min={30}
                        max={3600}
                    />
                    <p className="text-muted text-xs mt-1">
                        Vault will lock automatically after this period of inactivity
                    </p>
                </div>
            </div>

            <button
                className="btn btn-primary w-full mb-6"
                onClick={handleSaveSettings}
                disabled={saving}
            >
                {saving ? 'Saving...' : 'Save Settings'}
            </button>

            {/* Export Vault */}
            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                <h2 className="font-semibold mb-4">Data Export</h2>

                <p className="text-secondary text-sm mb-4">
                    Export your vault entries (without passwords) as a JSON file for backup or migration.
                </p>

                <button
                    className="btn btn-secondary w-full"
                    onClick={handleExportVault}
                    disabled={exporting}
                >
                    {exporting ? (
                        <>
                            <span className="spinner" style={{ width: '16px', height: '16px' }} />
                            Exporting...
                        </>
                    ) : (
                        <>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            Export Vault (JSON)
                        </>
                    )}
                </button>

                <p className="text-muted text-xs mt-2">
                    ⚠️ For full backup with passwords, use the encrypted .vaultx file directly.
                </p>
            </div>

            {/* Change Master Password */}
            <div className="card" style={{ padding: '1.5rem' }}>
                <h2 className="font-semibold mb-4">Change Master Password</h2>
                <form onSubmit={handleChangePassword}>
                    <div className="form-group">
                        <label className="form-label">Current Password</label>
                        <input
                            type="password"
                            className="input"
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            placeholder="Enter current password"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">New Password</label>
                        <input
                            type="password"
                            className="input"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Confirm New Password</label>
                        <input
                            type="password"
                            className="input"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            placeholder="Confirm new password"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn btn-danger w-full"
                        disabled={changingPassword || !oldPassword || !newPassword || !confirmNewPassword}
                    >
                        {changingPassword ? 'Changing Password...' : 'Change Master Password'}
                    </button>
                </form>

                <p className="text-muted text-xs mt-4 text-center">
                    ⚠️ Make sure to remember your new password. There is no recovery option.
                </p>
            </div>

            {/* About */}
            <div style={{ marginTop: '2rem', textAlign: 'center' }}>
                <p className="text-muted text-sm">VaultX v1.0.0</p>
                <p className="text-muted text-xs mt-1">Your secrets. Your machine. End of story.</p>
            </div>
        </div>
    );
}
