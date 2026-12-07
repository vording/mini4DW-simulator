import { describe, expect, it } from 'vitest';
import { adjustOwned, filterParts, formatYen, normalizeForSearch } from '../inventory';
import type { Part } from '../../types';

let seq = 0;
function part(p: Partial<Part>): Part {
  return {
    id: String(++seq),
    name: 'パーツ',
    category: 'その他',
    material: '',
    ownedQty: 0,
    unitPrice: null,
    weightG: null,
    spec: { kind: 'none' },
    memo: '',
    itemNo: null,
    builtin: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...p,
  };
}

const parts = [
  part({ name: '19mmオールアルミベアリングローラー', category: 'ローラー', ownedQty: 4 }),
  part({ name: 'FRPリヤワイドステー', category: 'ステー', ownedQty: 0 }),
  part({ name: 'カーボンマルチワイドステー', category: 'ステー', ownedQty: 1, memo: '予備あり' }),
  part({ name: 'ハイパーダッシュ3', category: 'モーター', ownedQty: 0 }),
];
const all = { category: 'all', owned: 'all', query: '' } as const;

describe('filterParts', () => {
  it('条件なしで全件', () => expect(filterParts(parts, all)).toHaveLength(4));
  it('カテゴリ', () => expect(filterParts(parts, { ...all, category: 'ステー' })).toHaveLength(2));
  it('持ってる / 持ってない', () => {
    expect(filterParts(parts, { ...all, owned: 'owned' }).map((p) => p.name)).toEqual([
      '19mmオールアルミベアリングローラー',
      'カーボンマルチワイドステー',
    ]);
    expect(filterParts(parts, { ...all, owned: 'notOwned' })).toHaveLength(2);
  });
  it('検索：全角半角・カタカナひらがな・メモも対象', () => {
    expect(filterParts(parts, { ...all, query: 'ｆｒｐ' })).toHaveLength(1);
    expect(filterParts(parts, { ...all, query: 'かーぼん' })).toHaveLength(1);
    expect(filterParts(parts, { ...all, query: '予備' })).toHaveLength(1);
  });
  it('複合条件', () => expect(filterParts(parts, { category: 'ステー', owned: 'notOwned', query: 'frp' })).toHaveLength(1));
});

describe('adjustOwned', () => {
  const now = new Date('2026-12-07T00:00:00.000Z');
  it('増減と updatedAt', () => {
    const r = adjustOwned(part({ ownedQty: 2 }), 1, now);
    expect(r.ownedQty).toBe(3);
    expect(r.updatedAt).toBe(now.toISOString());
    expect(adjustOwned(part({ ownedQty: 2 }), -1, now).ownedQty).toBe(1);
  });
  it('0 未満にならない', () => {
    const p = part({ ownedQty: 0 });
    expect(adjustOwned(p, -1, now)).toBe(p);
  });
});

describe('helpers', () => {
  it('formatYen', () => expect(formatYen(12345)).toBe('¥12,345'));
  it('normalizeForSearch', () => expect(normalizeForSearch('ア イ')).toBe('あい'));
});
