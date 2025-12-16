import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

type Theme = 'dark' | 'light';

interface ThemeContextType {
    theme: Theme;
    toggleTheme: () => void;
    setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

const THEME_KEY = 'vaultx-theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState<Theme>(() => {
        // Check localStorage first
        const stored = localStorage.getItem(THEME_KEY);
        if (stored === 'light' || stored === 'dark') {
            return stored;
        }
        // Default to dark for security-focused apps
        return 'dark';
    });

    const setTheme = useCallback((newTheme: Theme) => {
        setThemeState(newTheme);
        localStorage.setItem(THEME_KEY, newTheme);
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    // Apply theme to document
    useEffect(() => {
        const root = document.documentElement;

        if (theme === 'light') {
            root.style.setProperty('--color-bg-primary', '#f8fafc');
            root.style.setProperty('--color-bg-secondary', '#ffffff');
            root.style.setProperty('--color-bg-tertiary', '#f1f5f9');
            root.style.setProperty('--color-bg-card', 'rgba(255, 255, 255, 0.9)');
            root.style.setProperty('--color-border', 'rgba(0, 0, 0, 0.08)');
            root.style.setProperty('--color-border-hover', 'rgba(0, 0, 0, 0.15)');
            root.style.setProperty('--color-text-primary', '#0f172a');
            root.style.setProperty('--color-text-secondary', '#475569');
            root.style.setProperty('--color-text-muted', '#94a3b8');
        } else {
            root.style.setProperty('--color-bg-primary', '#0a0a0f');
            root.style.setProperty('--color-bg-secondary', '#111118');
            root.style.setProperty('--color-bg-tertiary', '#1a1a24');
            root.style.setProperty('--color-bg-card', 'rgba(26, 26, 36, 0.8)');
            root.style.setProperty('--color-border', 'rgba(255, 255, 255, 0.08)');
            root.style.setProperty('--color-border-hover', 'rgba(255, 255, 255, 0.15)');
            root.style.setProperty('--color-text-primary', '#f8fafc');
            root.style.setProperty('--color-text-secondary', '#94a3b8');
            root.style.setProperty('--color-text-muted', '#64748b');
        }
    }, [theme]);

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
