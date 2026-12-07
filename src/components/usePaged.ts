import { useState } from 'react';

/**
 * 長い一覧を少しずつ表示する。resetKey（絞り込み条件など）が変わると先頭の件数に戻る。
 */
export function usePaged<T>(list: T[], resetKey: string, step = 60) {
  const [state, setState] = useState({ key: resetKey, limit: step });
  const limit = state.key === resetKey ? state.limit : step;
  return {
    shown: list.slice(0, limit),
    rest: Math.max(0, list.length - limit),
    more: () => setState({ key: resetKey, limit: limit + step }),
  };
}
