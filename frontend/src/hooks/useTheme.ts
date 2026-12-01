import { useCallback, useEffect, useState } from 'react';

export type Appearance = 'light' | 'dark' | 'system';

/** The same key the shell's inline script reads before the first paint. */
const STORAGE_KEY = 'laravel-admin.appearance';

function applyAppearance(mode: Appearance) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = mode === 'dark' || (mode === 'system' && prefersDark);
  const html = document.documentElement;
  html.classList.toggle('dark', dark);
  html.style.colorScheme = dark ? 'dark' : 'light';
}

function savedAppearance(): Appearance {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Storage can be unavailable, such as in a private window.
  }
  return 'system';
}

export function useTheme() {
  const [appearance, setAppearanceState] = useState<Appearance>(savedAppearance);

  useEffect(() => {
    applyAppearance(appearance);
    if (appearance !== 'system') return;

    // Follow the operating system while the choice is "system".
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppearance('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [appearance]);

  const setAppearance = useCallback((next: Appearance) => {
    setAppearanceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still applies to this page.
    }
  }, []);

  return { appearance, setAppearance };
}
