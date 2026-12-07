import { useCallback, useEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
export const THEME_KEY = 'mini4wd-app/theme';

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* noop */
  }
  return 'system';
}

export function resolveTheme(pref: ThemePref, prefersLight: boolean): 'light' | 'dark' {
  if (pref === 'system') return prefersLight ? 'light' : 'dark';
  return pref;
}

function apply(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#eef4fb' : '#040b1e');
}

/** テーマ設定（端末に合わせる／ライト／ダーク）。設定は端末ごとに保存し、バックアップには含めない */
export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(readThemePref);
  const [prefersLight, setPrefersLight] = useState(() => window.matchMedia('(prefers-color-scheme: light)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const on = () => setPrefersLight(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const theme = resolveTheme(pref, prefersLight);
  useEffect(() => apply(theme), [theme]);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    try {
      localStorage.setItem(THEME_KEY, p);
    } catch {
      /* noop */
    }
  }, []);

  return { pref, theme, setPref };
}
