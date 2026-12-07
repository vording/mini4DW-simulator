import type { Part, PartCategory, PartStatus } from '../types';

export interface PartFilter {
  category: PartCategory | 'all';
  status: PartStatus | 'all';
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
    if (filter.status !== 'all' && p.status !== filter.status) return false;
    if (q && !normalizeForSearch(p.name).includes(q)) return false;
    return true;
  });
}

export interface ToBuyTotal {
  /** 単価×数量の合計（円） */
  total: number;
  /** 買う予定の品目数 */
  itemCount: number;
  /** 単価未入力で合計に含められなかった品目数 */
  unpricedCount: number;
}

/** 「買う」リストの合計金額 = Σ(単価 × 購入数)。単価未入力は除外して件数を返す */
export function calcToBuyTotal(parts: Part[]): ToBuyTotal {
  let total = 0;
  let itemCount = 0;
  let unpricedCount = 0;
  for (const p of parts) {
    if (p.status !== 'toBuy') continue;
    itemCount++;
    if (p.unitPrice === null) {
      unpricedCount++;
      continue;
    }
    total += p.unitPrice * p.quantity;
  }
  return { total, itemCount, unpricedCount };
}

/** 数量を増減する。0未満にはならない */
export function adjustQuantity(part: Part, delta: number, now = new Date()): Part {
  const quantity = Math.max(0, Math.floor(part.quantity + delta));
  if (quantity === part.quantity) return part;
  return { ...part, quantity, updatedAt: now.toISOString() };
}

export function formatYen(n: number): string {
  return `¥${Math.round(n).toLocaleString('ja-JP')}`;
}
