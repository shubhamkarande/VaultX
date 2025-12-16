import { useState, useCallback } from 'react';
import { vaultService, passwordService, PasswordStrength } from '../services/tauri';

interface LockScreenProps {
    vaultExists: boolean;
    onUnlock: () => void;
}

export function LockScreen({ vaultExists, onUnlock }: LockScreenProps) {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [strength, setStrength] = useState<PasswordStrength | null>(null);

    const isSetup = !vaultExists;

    const handlePasswordChange = useCallback(async (value: string) => {
        setPassword(value);
        setError(null);
        if (isSetup && value.length > 0) {
            try {
                const s = await passwordService.checkStrength(value);
                setStrength(s);
            } catch {
                // Ignore strength check errors
            }
        }
    }, [isSetup]);

    const handleSubmit = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        if (!password) return;

        if (isSetup) {
            if (password !== confirmPassword) {
                setError('Passwords do not match');
                return;
            }
            if (password.length < 8) {
                setError('Password must be at least 8 characters');
                return;
            }
        }

        setLoading(true);
        setError(null);

        try {
            if (isSetup) {
                await vaultService.init(password);
            } else {
                const success = await vaultService.unlock(password);
                if (!success) {
                    setError('Invalid password');
                    setLoading(false);
                    return;
                }
            }
            onUnlock();
        } catch (e) {
            setError(String(e));
        } finally {
            setLoading(false);
        }
    }, [password, confirmPassword, isSetup, onUnlock]);

    const getStrengthClass = (score: number) => {
        if (score <= 1) return 'weak';
        if (score === 2) return 'fair';
        if (score === 3) return 'good';
        return 'strong';
    };

    return (
        <div className="lock-screen">
            <div className="lock-card card">
                {/* Lock Icon */}
                <div className="lock-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                </div>

                {/* Title */}
                <h1 className="text-center font-semibold text-xl mb-2">
                    {isSetup ? 'Create Your Vault' : 'Unlock VaultX'}
                </h1>
                <p className="text-center text-secondary text-sm mb-6">
                    {isSetup
                        ? 'Set a strong master password to protect your data'
                        : 'Enter your master password to continue'}
                </p>

                {/* Form */}
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Master Password</label>
                        <div style={{ position: 'relative' }}>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="input"
                                value={password}
                                onChange={(e) => handlePasswordChange(e.target.value)}
                                placeholder="Enter your master password"
                                autoFocus
                                disabled={loading}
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
                                    padding: '0.25rem',
                                }}
                            >
                                {showPassword ? (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                        <line x1="1" y1="1" x2="23" y2="23" />
                                    </svg>
                                ) : (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                        <circle cx="12" cy="12" r="3" />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Password Strength (Setup only) */}
                    {isSetup && strength && (
                        <div className="mb-4">
                            <div className="strength-meter">
                                {[0, 1, 2, 3].map((i) => (
                                    <div
                                        key={i}
                                        className={`strength-bar ${i < strength.score ? 'active ' + getStrengthClass(strength.score) : ''}`}
                                    />
                                ))}
                            </div>
                            <p className="text-xs text-secondary mt-2">{strength.feedback}</p>
                        </div>
                    )}

                    {/* Confirm Password (Setup only) */}
                    {isSetup && (
                        <div className="form-group">
                            <label className="form-label">Confirm Password</label>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="input"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm your master password"
                                disabled={loading}
                            />
                        </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="text-danger text-sm mb-4 text-center">{error}</div>
                    )}

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="btn btn-primary w-full"
                        disabled={loading || !password || (isSetup && !confirmPassword)}
                    >
                        {loading ? (
                            <span className="spinner" />
                        ) : isSetup ? (
                            'Create Vault'
                        ) : (
                            'Unlock'
                        )}
                    </button>
                </form>

                {/* Footer */}
                <p className="text-center text-muted text-xs mt-6">
                    {isSetup
                        ? 'Your password is never stored. Make sure to remember it!'
                        : 'Your secrets. Your machine. End of story.'}
                </p>
            </div>
        </div>
    );
}
