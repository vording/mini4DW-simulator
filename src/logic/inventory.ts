import type { Part, PartCategory } from '../types';

export type OwnedFilter = 'all' | 'owned' | 'notOwned';

export interface PartFilter {
  category: PartCategory | 'all';
  owned: OwnedFilter;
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
    if (filter.owned === 'owned' && p.ownedQty <= 0) return false;
    if (filter.owned === 'notOwned' && p.ownedQty > 0) return false;
    if (q && !normalizeForSearch(p.name).includes(q) && !normalizeForSearch(p.memo).includes(q)) return false;
    return true;
  });
}

/** 所持数を増減する。0未満にはならない */
export function adjustOwned(part: Part, delta: number, now = new Date()): Part {
  const ownedQty = Math.max(0, Math.floor(part.ownedQty + delta));
  if (ownedQty === part.ownedQty) return part;
  return { ...part, ownedQty, updatedAt: now.toISOString() };
}

export function formatYen(n: number): string {
  return `¥${Math.round(n).toLocaleString('ja-JP')}`;
}
