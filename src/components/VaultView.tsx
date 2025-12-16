import { useState, useEffect, useCallback } from 'react';
import {
    entryService,
    clipboardService,
    passwordService,
    EntryPreview,
    VaultEntry,
    NewEntry,
} from '../services/tauri';

interface EntryModalProps {
    entry: VaultEntry | null;
    isNew: boolean;
    onSave: (entry: NewEntry | VaultEntry) => void;
    onClose: () => void;
}

function EntryModal({ entry, isNew, onSave, onClose }: EntryModalProps) {
    const [site, setSite] = useState(entry?.site ?? '');
    const [username, setUsername] = useState(entry?.username ?? '');
    const [password, setPassword] = useState(entry?.password ?? '');
    const [notes, setNotes] = useState(entry?.notes ?? '');
    const [showPassword, setShowPassword] = useState(false);
    const [generating, setGenerating] = useState(false);

    const handleGeneratePassword = async () => {
        setGenerating(true);
        try {
            const pwd = await passwordService.generate({
                length: 20,
                uppercase: true,
                lowercase: true,
                numbers: true,
                symbols: true,
            });
            setPassword(pwd);
            setShowPassword(true);
        } catch (e) {
            console.error('Failed to generate password:', e);
        } finally {
            setGenerating(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isNew) {
            onSave({ site, username, password, notes });
        } else if (entry) {
            onSave({ ...entry, site, username, password, notes });
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3 className="font-semibold">{isNew ? 'Add Entry' : 'Edit Entry'}</h3>
                    <button
                        className="btn btn-icon btn-secondary"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        <div className="form-group">
                            <label className="form-label">Site / Service</label>
                            <input
                                type="text"
                                className="input"
                                value={site}
                                onChange={(e) => setSite(e.target.value)}
                                placeholder="e.g., github.com"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Username / Email</label>
                            <input
                                type="text"
                                className="input"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="e.g., user@example.com"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Password</label>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <div style={{ flex: 1, position: 'relative' }}>
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        className="input"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Password"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        style={{
                                            position: 'absolute',
                                            right: '0.75rem',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            background: 'none',
                                            border: 'none',
                                            color: 'var(--color-text-muted)',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {showPassword ? '👁️' : '👁️‍🗨️'}
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleGeneratePassword}
                                    disabled={generating}
                                    title="Generate password"
                                >
                                    {generating ? '...' : '🎲'}
                                </button>
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Notes</label>
                            <textarea
                                className="input"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Optional notes (e.g., 2FA enabled)"
                                rows={3}
                                style={{ resize: 'vertical' }}
                            />
                        </div>
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            Cancel
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={!site}>
                            {isNew ? 'Add Entry' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export function VaultView() {
    const [entries, setEntries] = useState<EntryPreview[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [selectedEntry, setSelectedEntry] = useState<VaultEntry | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [isNewEntry, setIsNewEntry] = useState(false);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const loadEntries = useCallback(async () => {
        try {
            const list = searchQuery
                ? await entryService.search(searchQuery)
                : await entryService.list();
            setEntries(list);
        } catch (e) {
            setError(String(e));
        } finally {
            setLoading(false);
        }
    }, [searchQuery]);

    useEffect(() => {
        loadEntries();
    }, [loadEntries]);

    const handleAddNew = () => {
        setSelectedEntry(null);
        setIsNewEntry(true);
        setShowModal(true);
    };

    const handleEditEntry = async (id: string) => {
        try {
            const entry = await entryService.get(id);
            setSelectedEntry(entry);
            setIsNewEntry(false);
            setShowModal(true);
        } catch (e) {
            setError(String(e));
        }
    };

    const handleSave = async (data: NewEntry | VaultEntry) => {
        try {
            if (isNewEntry) {
                await entryService.add(data as NewEntry);
            } else {
                await entryService.update(data as VaultEntry);
            }
            setShowModal(false);
            loadEntries();
        } catch (e) {
            setError(String(e));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this entry?')) return;
        try {
            await entryService.delete(id);
            setShowModal(false);
            setSelectedEntry(null);
            loadEntries();
        } catch (e) {
            setError(String(e));
        }
    };

    const handleCopyPassword = async (id: string) => {
        try {
            const entry = await entryService.get(id);
            await clipboardService.copy(entry.password);
            setCopiedId(id);
            setTimeout(() => setCopiedId(null), 2000);
        } catch (e) {
            setError(String(e));
        }
    };

    const handleCopyUsername = async (id: string) => {
        try {
            const entry = await entryService.get(id);
            await clipboardService.copy(entry.username);
            setCopiedId(id + '-user');
            setTimeout(() => setCopiedId(null), 2000);
        } catch (e) {
            setError(String(e));
        }
    };

    const getInitial = (site: string) => {
        return site.charAt(0).toUpperCase();
    };

    const formatDate = (timestamp: number) => {
        return new Date(timestamp * 1000).toLocaleDateString();
    };

    return (
        <div style={{ padding: '1.5rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                    <h1 className="font-semibold text-xl">Password Vault</h1>
                    <p className="text-secondary text-sm mt-1">
                        {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                    </p>
                </div>
                <button className="btn btn-primary" onClick={handleAddNew}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    Add Entry
                </button>
            </div>

            {/* Search */}
            <div className="mb-4">
                <input
                    type="text"
                    className="input"
                    placeholder="Search entries..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Error */}
            {error && (
                <div className="text-danger text-sm mb-4">{error}</div>
            )}

            {/* Entry List */}
            <div className="card">
                {loading ? (
                    <div style={{ padding: '2rem', textAlign: 'center' }}>
                        <div className="spinner" style={{ margin: '0 auto' }} />
                    </div>
                ) : entries.length === 0 ? (
                    <div style={{ padding: '3rem', textAlign: 'center' }}>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.5" style={{ margin: '0 auto 1rem' }}>
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                        <p className="text-muted">No entries yet</p>
                        <p className="text-muted text-sm mt-1">Click "Add Entry" to create your first password</p>
                    </div>
                ) : (
                    entries.map((entry) => (
                        <div key={entry.id} className="entry-item">
                            <div
                                className="entry-icon"
                                style={{
                                    background: `hsl(${entry.site.charCodeAt(0) * 10}, 50%, 30%)`,
                                }}
                            >
                                {getInitial(entry.site)}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="font-medium" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {entry.site}
                                </div>
                                <div className="text-secondary text-sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {entry.username}
                                </div>
                            </div>
                            <div className="text-muted text-xs" style={{ whiteSpace: 'nowrap' }}>
                                {formatDate(entry.updated_at)}
                            </div>
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                                <button
                                    className={`btn btn-icon btn-secondary ${copiedId === entry.id + '-user' ? 'copy-feedback' : ''}`}
                                    onClick={() => handleCopyUsername(entry.id)}
                                    title="Copy username"
                                >
                                    👤
                                </button>
                                <button
                                    className={`btn btn-icon btn-secondary ${copiedId === entry.id ? 'copy-feedback' : ''}`}
                                    onClick={() => handleCopyPassword(entry.id)}
                                    title="Copy password"
                                >
                                    {copiedId === entry.id ? '✓' : '🔑'}
                                </button>
                                <button
                                    className="btn btn-icon btn-secondary"
                                    onClick={() => handleEditEntry(entry.id)}
                                    title="Edit entry"
                                >
                                    ✏️
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <EntryModal
                    entry={selectedEntry}
                    isNew={isNewEntry}
                    onSave={handleSave}
                    onClose={() => setShowModal(false)}
                />
            )}

            {/* Delete Button in Modal */}
            {showModal && selectedEntry && !isNewEntry && (
                <div style={{ position: 'fixed', bottom: '2rem', left: '50%', transform: 'translateX(-50%)', zIndex: 51 }}>
                    <button
                        className="btn btn-danger"
                        onClick={() => handleDelete(selectedEntry.id)}
                    >
                        Delete Entry
                    </button>
                </div>
            )}
        </div>
    );
}
