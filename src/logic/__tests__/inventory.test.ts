import { describe, expect, it } from 'vitest';
import { adjustQuantity, calcToBuyTotal, filterParts, formatYen, normalizeForSearch } from '../inventory';
import type { Part } from '../../types';

let seq = 0;
function part(p: Partial<Part>): Part {
  return {
    id: String(++seq),
    name: 'パーツ',
    category: 'その他',
    material: '',
    quantity: 1,
    unitPrice: null,
    memo: '',
    status: 'owned',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...p,
  };
}

const parts = [
  part({ name: '19mmオールアルミベアリングローラー', category: 'ローラー', status: 'owned', quantity: 4, unitPrice: 1200 }),
  part({ name: 'FRPリヤワイドステー', category: 'ステー', status: 'toBuy', quantity: 2, unitPrice: 400 }),
  part({ name: 'カーボンマルチワイドステー', category: 'ステー', status: 'toBuy', quantity: 1, unitPrice: 900 }),
  part({ name: 'ハイパーダッシュ3', category: 'モーター', status: 'toBuy', quantity: 3, unitPrice: null }),
];

describe('filterParts', () => {
  it('条件なしで全件', () => {
    expect(filterParts(parts, { category: 'all', status: 'all', query: '' })).toHaveLength(4);
  });
  it('カテゴリで絞り込み', () => {
    expect(filterParts(parts, { category: 'ステー', status: 'all', query: '' })).toHaveLength(2);
  });
  it('状態で絞り込み', () => {
    expect(filterParts(parts, { category: 'all', status: 'toBuy', query: '' })).toHaveLength(3);
  });
  it('名前検索：大文字小文字・全角半角・カタカナひらがなを区別しない', () => {
    expect(filterParts(parts, { category: 'all', status: 'all', query: 'ｆｒｐ' })).toHaveLength(1);
    expect(filterParts(parts, { category: 'all', status: 'all', query: 'かーぼん' })).toHaveLength(1);
    expect(filterParts(parts, { category: 'all', status: 'all', query: 'ステー' })).toHaveLength(2);
  });
  it('複合条件', () => {
    expect(filterParts(parts, { category: 'ステー', status: 'toBuy', query: 'frp' })).toHaveLength(1);
  });
});

describe('calcToBuyTotal', () => {
  it('買うリストの 単価×数量 を合計し、単価未入力を数える', () => {
    expect(calcToBuyTotal(parts)).toEqual({ total: 400 * 2 + 900, itemCount: 3, unpricedCount: 1 });
  });
  it('空なら 0', () => {
    expect(calcToBuyTotal([])).toEqual({ total: 0, itemCount: 0, unpricedCount: 0 });
  });
});

describe('adjustQuantity', () => {
  const now = new Date('2026-12-07T00:00:00.000Z');
  it('増減する', () => {
    expect(adjustQuantity(part({ quantity: 2 }), 1, now).quantity).toBe(3);
    expect(adjustQuantity(part({ quantity: 2 }), -1, now).quantity).toBe(1);
  });
  it('0 未満にならない（変化なしなら同じオブジェクト）', () => {
    const p = part({ quantity: 0 });
    expect(adjustQuantity(p, -1, now)).toBe(p);
  });
  it('updatedAt を更新', () => {
    expect(adjustQuantity(part({ quantity: 0 }), 1, now).updatedAt).toBe(now.toISOString());
  });
});

describe('helpers', () => {
  it('formatYen', () => {
    expect(formatYen(12345)).toBe('¥12,345');
  });
  it('normalizeForSearch', () => {
    expect(normalizeForSearch('ア イ')).toBe('あい');
  });
});
