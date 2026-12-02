// A custom React hook for dark / light mode.
// First visit: follow the computer's setting. After that: remember the user's choice.
import { useEffect, useState } from 'react';
import { readJSON, writeJSON, KEYS } from '../utils/storage';

function initialTheme() {
  const saved = readJSON(KEYS.theme, null);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState(initialTheme);

  // Every time the theme changes: update the <html> class and save it.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    writeJSON(KEYS.theme, theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  return { theme, toggleTheme };
}
