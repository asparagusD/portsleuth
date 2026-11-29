// Theme (C8.3): System, Dark or Light, picked in the top bar. System follows Windows' setting
// live. The choice is kept in localStorage on this computer only; storage may be unavailable
// (blocked, private), so every read and write is guarded and the fallback is System.
// The resolved theme is written to <html data-theme>, which tokens.css reads; `applyTheme` also
// runs in main.tsx before the first render, so the page never paints in the wrong theme.
import { useCallback, useEffect, useState } from 'react';

export type ThemeChoice = 'system' | 'dark' | 'light';

export const THEME_KEY = 'portsleuth.theme';
const CHOICES: readonly ThemeChoice[] = ['system', 'dark', 'light'];
const LIGHT_QUERY = '(prefers-color-scheme: light)';

/** The saved choice, or System when nothing (valid) is saved or storage cannot be read. */
export function readThemeChoice(): ThemeChoice {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return CHOICES.includes(saved as ThemeChoice) ? (saved as ThemeChoice) : 'system';
  } catch {
    return 'system';
  }
}

function saveThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Not saved: the choice still applies for this session.
  }
}

/** Whether Windows (the WebView) asks for light; dark when the query is unavailable. */
function systemPrefersLight(): boolean {
  return window.matchMedia?.(LIGHT_QUERY).matches ?? false;
}

/** Writes the resolved theme to <html data-theme>; returns it. */
export function applyTheme(choice: ThemeChoice): 'dark' | 'light' {
  const resolved = choice === 'system' ? (systemPrefersLight() ? 'light' : 'dark') : choice;
  document.documentElement.dataset.theme = resolved;
  return resolved;
}

/** The current choice and a setter that applies and saves it; System tracks Windows live. */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);

  useEffect(() => {
    applyTheme(choice);
    if (choice !== 'system') return;
    const query = window.matchMedia?.(LIGHT_QUERY);
    if (!query) return;
    const follow = () => applyTheme('system');
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [choice]);

  const choose = useCallback((next: ThemeChoice) => {
    saveThemeChoice(next);
    setChoice(next);
  }, []);

  return [choice, choose];
}
