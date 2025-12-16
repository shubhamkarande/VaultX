import { useEffect, useRef, useCallback } from 'react';
import { vaultService, settingsService } from '../services/tauri';

interface UseAutoLockOptions {
    onLock: () => void;
    enabled: boolean;
}

/**
 * Hook that monitors user activity and triggers auto-lock after inactivity
 */
export function useAutoLock({ onLock, enabled }: UseAutoLockOptions) {
    const timeoutRef = useRef<number | null>(null);
    const lastActivityRef = useRef<number>(Date.now());

    const resetTimer = useCallback(async () => {
        lastActivityRef.current = Date.now();

        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }

        if (!enabled) return;

        try {
            const settings = await settingsService.get();
            const timeoutMs = settings.autoLockSeconds * 1000;

            timeoutRef.current = window.setTimeout(async () => {
                try {
                    await vaultService.lock();
                    onLock();
                } catch (e) {
                    console.error('Failed to auto-lock:', e);
                }
            }, timeoutMs);
        } catch (e) {
            console.error('Failed to get settings:', e);
        }
    }, [enabled, onLock]);

    useEffect(() => {
        if (!enabled) {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
            return;
        }

        // Start the timer
        resetTimer();

        // Activity events to monitor
        const events = [
            'mousedown',
            'mousemove',
            'keydown',
            'scroll',
            'touchstart',
            'click',
        ];

        const handleActivity = () => {
            // Debounce - don't reset if last activity was very recent
            const now = Date.now();
            if (now - lastActivityRef.current > 1000) {
                resetTimer();
            }
        };

        // Add event listeners
        events.forEach((event) => {
            document.addEventListener(event, handleActivity, { passive: true });
        });

        return () => {
            // Cleanup
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
            events.forEach((event) => {
                document.removeEventListener(event, handleActivity);
            });
        };
    }, [enabled, resetTimer]);

    return { resetTimer };
}
