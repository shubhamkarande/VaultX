import { useState, useEffect, useCallback } from 'react';
import './index.css';
import { vaultService, VaultStatus } from './services/tauri';
import { LockScreen } from './components/LockScreen';
import { MainLayout } from './components/MainLayout';
import { useAutoLock } from './hooks/useAutoLock';
import { ThemeProvider } from './hooks/useTheme';

function AppContent() {
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const s = await vaultService.status();
      setStatus(s);
      setError(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const handleUnlock = useCallback(() => {
    checkStatus();
  }, [checkStatus]);

  const handleLock = useCallback(async () => {
    try {
      await vaultService.lock();
      await checkStatus();
    } catch (e) {
      setError(String(e));
    }
  }, [checkStatus]);

  // Auto-lock timer - only active when vault is unlocked
  useAutoLock({
    onLock: handleLock,
    enabled: status?.unlocked ?? false,
  });

  if (loading) {
    return (
      <div className="lock-screen">
        <div className="spinner" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="lock-screen">
        <div className="lock-card card">
          <div className="text-center text-danger mb-4">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h2 className="text-center font-semibold mb-2">Error</h2>
          <p className="text-center text-secondary text-sm mb-4">{error}</p>
          <button className="btn btn-primary w-full" onClick={checkStatus}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!status?.unlocked) {
    return (
      <LockScreen
        vaultExists={status?.exists ?? false}
        onUnlock={handleUnlock}
      />
    );
  }

  return <MainLayout onLock={handleLock} />;
}

function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
