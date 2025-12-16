import { useState, useRef } from 'react';
import { fileService } from '../services/tauri';
import { open } from '@tauri-apps/plugin-dialog';

type Mode = 'encrypt' | 'decrypt';

export function FileEncrypt() {
    const [mode, setMode] = useState<Mode>('encrypt');
    const [selectedFile, setSelectedFile] = useState<string | null>(null);
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const dropRef = useRef<HTMLDivElement>(null);

    const handleSelectFile = async () => {
        try {
            const file = await open({
                multiple: false,
                filters: mode === 'decrypt'
                    ? [{ name: 'VaultX Files', extensions: ['vaultx'] }]
                    : undefined,
            });
            if (file) {
                setSelectedFile(file);
                setResult(null);
            }
        } catch (e) {
            console.error('File selection error:', e);
        }
    };

    const handleProcess = async () => {
        if (!selectedFile || !password) return;

        if (mode === 'encrypt' && password !== confirmPassword) {
            setResult({ success: false, message: 'Passwords do not match' });
            return;
        }

        setProcessing(true);
        setResult(null);

        try {
            let outputPath: string;
            if (mode === 'encrypt') {
                outputPath = await fileService.encrypt(selectedFile, password);
            } else {
                outputPath = await fileService.decrypt(selectedFile, password);
            }
            setResult({
                success: true,
                message: `File ${mode === 'encrypt' ? 'encrypted' : 'decrypted'} successfully!\nSaved to: ${outputPath}`,
            });
            setSelectedFile(null);
            setPassword('');
            setConfirmPassword('');
        } catch (e) {
            setResult({
                success: false,
                message: String(e),
            });
        } finally {
            setProcessing(false);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        // Note: In Tauri, drag-drop provides file paths differently
        // This is a placeholder - actual implementation would use Tauri's drag-drop event
    };

    const getFileName = (path: string) => {
        return path.split(/[/\\]/).pop() || path;
    };

    return (
        <div style={{ padding: '1.5rem' }}>
            {/* Header */}
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 className="font-semibold text-xl">File Encryption</h1>
                <p className="text-secondary text-sm mt-1">
                    Encrypt or decrypt files using AES-256-GCM
                </p>
            </div>

            {/* Mode Toggle */}
            <div className="card" style={{ padding: '0.25rem', marginBottom: '1.5rem', display: 'inline-flex', background: 'var(--color-bg-secondary)' }}>
                <button
                    className={`btn ${mode === 'encrypt' ? 'btn-primary' : ''}`}
                    onClick={() => { setMode('encrypt'); setSelectedFile(null); setResult(null); }}
                    style={{ borderRadius: '0.375rem' }}
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    Encrypt
                </button>
                <button
                    className={`btn ${mode === 'decrypt' ? 'btn-primary' : ''}`}
                    onClick={() => { setMode('decrypt'); setSelectedFile(null); setResult(null); }}
                    style={{ borderRadius: '0.375rem' }}
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                    </svg>
                    Decrypt
                </button>
            </div>

            {/* Drop Zone / File Selection */}
            <div
                ref={dropRef}
                className={`drop-zone ${isDragging ? 'active' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleSelectFile}
                style={{ cursor: 'pointer', marginBottom: '1.5rem' }}
            >
                {selectedFile ? (
                    <div>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="2" style={{ margin: '0 auto 1rem' }}>
                            <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
                            <polyline points="13 2 13 9 20 9" />
                            <polyline points="9 15 12 18 15 15" />
                        </svg>
                        <p className="font-medium">{getFileName(selectedFile)}</p>
                        <p className="text-secondary text-sm mt-1">Click to change file</p>
                    </div>
                ) : (
                    <div>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.5" style={{ margin: '0 auto 1rem' }}>
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        <p className="font-medium">Click to select a file</p>
                        <p className="text-secondary text-sm mt-1">
                            {mode === 'encrypt' ? 'Any file type' : '.vaultx files only'}
                        </p>
                    </div>
                )}
            </div>

            {/* Password Input */}
            {selectedFile && (
                <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                    <div className="form-group">
                        <label className="form-label">
                            {mode === 'encrypt' ? 'Encryption Password' : 'Decryption Password'}
                        </label>
                        <div style={{ position: 'relative' }}>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="input"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={mode === 'encrypt' ? 'Enter a strong password' : 'Enter the password used for encryption'}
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
                    </div>

                    {mode === 'encrypt' && (
                        <div className="form-group mb-0">
                            <label className="form-label">Confirm Password</label>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="input"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm your password"
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Result */}
            {result && (
                <div
                    className={`card ${result.success ? 'badge-success' : 'badge-danger'}`}
                    style={{
                        padding: '1rem',
                        marginBottom: '1.5rem',
                        background: result.success ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        borderColor: result.success ? 'var(--color-success)' : 'var(--color-danger)',
                    }}
                >
                    <p className={result.success ? 'text-success' : 'text-danger'} style={{ whiteSpace: 'pre-wrap' }}>
                        {result.message}
                    </p>
                </div>
            )}

            {/* Action Button */}
            {selectedFile && (
                <button
                    className="btn btn-primary"
                    onClick={handleProcess}
                    disabled={processing || !password || (mode === 'encrypt' && !confirmPassword)}
                    style={{ width: '100%' }}
                >
                    {processing ? (
                        <>
                            <span className="spinner" />
                            {mode === 'encrypt' ? 'Encrypting...' : 'Decrypting...'}
                        </>
                    ) : (
                        <>
                            {mode === 'encrypt' ? (
                                <>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                    </svg>
                                    Encrypt File
                                </>
                            ) : (
                                <>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                                    </svg>
                                    Decrypt File
                                </>
                            )}
                        </>
                    )}
                </button>
            )}

            {/* Info */}
            <div style={{ marginTop: '2rem' }}>
                <h3 className="font-medium mb-2">How it works</h3>
                <ul className="text-secondary text-sm" style={{ lineHeight: 1.8 }}>
                    <li>• Files are encrypted using <strong>AES-256-GCM</strong> authenticated encryption</li>
                    <li>• A key is derived from your password using <strong>Argon2id</strong></li>
                    <li>• Large files are processed in <strong>64KB chunks</strong> for streaming</li>
                    <li>• Encrypted files have the <strong>.vaultx</strong> extension</li>
                    <li>• The password is <strong>never stored</strong> - remember it!</li>
                </ul>
            </div>
        </div>
    );
}
