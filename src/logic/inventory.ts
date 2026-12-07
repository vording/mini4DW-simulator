import type { Part, PartCategory } from '../types';

export interface PartFilter {
  category: PartCategory | 'all';
  query: string;
}

/** 検索用に文字をそろえる（全角英数→半角、カタカナ→ひらがな、小文字化） */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '');
}

export function filterParts(parts: Part[], filter: PartFilter): Part[] {
  const q = normalizeForSearch(filter.query);
  return parts.filter((p) => {
    if (filter.category !== 'all' && p.category !== filter.category) return false;
    if (q && ![p.name, p.memo, p.itemNo ?? ''].some((t) => normalizeForSearch(t).includes(q))) return false;
    return true;
  });
}

export function formatYen(n: number): string {
  return `¥${Math.round(n).toLocaleString('ja-JP')}`;
}
