import { useEffect, useState } from 'react';
import { avisarTema } from './android.ts';

export type ThemePreference = 'light' | 'dark' | 'system';

const THEME_STORAGE_KEY = 'openebd_theme';

export function getStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // ignore
  }
  return 'system';
}

export function resolveEffectiveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyTheme(pref: ThemePreference): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', effective);
    // Mesma cor do topo do app, para a barra de status não destoar.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', effective === 'dark' ? '#16161A' : '#FFFFFF');
    avisarTema(effective === 'dark');
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('openebd:theme-changed', { detail: { pref, effective } }));
  }
  return effective;
}

export function initTheme(): void {
  const pref = getStoredTheme();
  applyTheme(pref);

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (getStoredTheme() === 'system') {
        applyTheme('system');
      }
    });
  }
}

/** Tema em uso e a ação de alternar, sempre em dia com as outras telas. */
export function useTemaEfetivo(): ['light' | 'dark', () => void] {
  const [tema, setTema] = useState(() => resolveEffectiveTheme(getStoredTheme()));
  useEffect(() => {
    const atualizar = () => setTema(resolveEffectiveTheme(getStoredTheme()));
    window.addEventListener('openebd:theme-changed', atualizar);
    return () => window.removeEventListener('openebd:theme-changed', atualizar);
  }, []);
  return [tema, toggleLightDark];
}

export function toggleLightDark(): 'light' | 'dark' {
  const current = resolveEffectiveTheme(getStoredTheme());
  const next: ThemePreference = current === 'dark' ? 'light' : 'dark';
  return applyTheme(next);
}
