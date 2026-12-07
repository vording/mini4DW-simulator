import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData } from '../types';
import { validateAppData } from '../logic/backup';
import { createDefaultData } from './defaults';

export const STORAGE_KEY = 'mini4wd-app/v1';
const BROKEN_KEY = 'mini4wd-app/broken-backup';

interface LoadResult {
  data: AppData;
  warning?: string;
}

function load(): LoadResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { data: createDefaultData(), warning: 'ブラウザの保存領域を利用できません。データは保存されません。' };
  }
  if (raw === null) return { data: createDefaultData() };
  try {
    const r = validateAppData(JSON.parse(raw));
    if (r.ok && r.migratedFrom) {
      // 変換前のデータも念のため退避しておく
      try {
        localStorage.setItem(BROKEN_KEY.replace('broken', `v${r.migratedFrom}`), raw);
      } catch {
        /* noop */
      }
      return {
        data: r.data,
        warning:
          r.migratedFrom === 1
            ? '以前のバージョンのデータを新しい形式に変換しました（パーツの「買う」は所持数0になりました）。'
            : 'パーツ一覧をタミヤ公式の製品カタログに更新しました。持っているパーツと構成で使っているパーツはそのまま残っています。',
      };
    }
    if (r.ok) return { data: r.data };
    throw new Error(r.error);
  } catch (e) {
    // 壊れたデータは消さずに退避しておく
    try {
      localStorage.setItem(BROKEN_KEY, raw);
    } catch {
      /* noop */
    }
    return {
      data: createDefaultData(),
      warning: `保存データを読み込めなかったため初期状態で起動しました（${(e as Error).message}）。`,
    };
  }
}

type Updater = (prev: AppData) => AppData;

interface Ctx {
  data: AppData;
  update: (fn: Updater) => void;
  replace: (data: AppData) => void;
  warning: string | null;
  dismissWarning: () => void;
}

const AppDataContext = createContext<Ctx | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const initial = useRef<LoadResult | null>(null);
  if (initial.current === null) initial.current = load();
  const [data, setData] = useState<AppData>(initial.current.data);
  const [warning, setWarning] = useState<string | null>(initial.current.warning ?? null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      setWarning('データを保存できませんでした（保存領域の容量不足の可能性があります）。');
    }
  }, [data]);

  const update = useCallback((fn: Updater) => setData((prev) => fn(prev)), []);
  const replace = useCallback((next: AppData) => setData(next), []);
  const dismissWarning = useCallback(() => setWarning(null), []);

  return (
    <AppDataContext.Provider value={{ data, update, replace, warning, dismissWarning }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): Ctx {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
