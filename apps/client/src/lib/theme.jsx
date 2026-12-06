/**
 * Theme: Nero (dark) by default, Ivory (light) when the system prefers it, unless
 * the user picked one (DESIGN_SYSTEM 2). public/theme-init.js applies the same
 * rule before React loads; keep THEME_STORAGE_KEY in step with it.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const THEME_STORAGE_KEY = 'autolink.theme';
export const THEME_CHOICES = Object.freeze(['system', 'dark', 'light']);
const LIGHT_QUERY = '(prefers-color-scheme: light)';

function readStoredChoice() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'dark' || stored === 'light' ? stored : 'system';
  } catch {
    // Storage can be blocked (privacy mode); fall back to the system theme.
    return 'system';
  }
}

const systemTheme = () => (window.matchMedia?.(LIGHT_QUERY).matches ? 'light' : 'dark');

const ThemeContext = createContext(null);

/** Provides { choice, theme, setChoice } and keeps <html data-theme> in sync. */
export function ThemeProvider({ children }) {
  const [choice, setChoiceState] = useState(readStoredChoice);
  const [system, setSystem] = useState(systemTheme);

  useEffect(() => {
    const query = window.matchMedia?.(LIGHT_QUERY);
    if (!query) return undefined;
    const onChange = () => setSystem(systemTheme());
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const theme = choice === 'system' ? system : choice;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setChoice = useCallback((next) => {
    setChoiceState(next);
    try {
      if (next === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Not saved when storage is blocked; the choice still applies for this visit.
    }
  }, []);

  const value = useMemo(() => ({ choice, theme, setChoice }), [choice, theme, setChoice]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>.');
  return context;
}
