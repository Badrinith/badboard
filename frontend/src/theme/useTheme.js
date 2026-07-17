import { useEffect, useState } from 'react';

const KEY = 'badboard.theme';

export function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function useTheme(initial = 'dark') {
  const [mode, setMode] = useState(() => {
    try {
      return localStorage.getItem(KEY) || initial;
    } catch (e) {
      return initial;
    }
  });

  useEffect(() => {
    applyTheme(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch (e) {
      /* storage unavailable — theme still applied */
    }
  }, [mode]);

  return { mode, setMode, toggle: () => setMode((m) => (m === 'dark' ? 'light' : 'dark')) };
}
