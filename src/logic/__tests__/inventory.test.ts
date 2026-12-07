import { describe, expect, it } from 'vitest';
import { filterParts, formatYen, normalizeForSearch } from '../inventory';
import type { Part } from '../../types';

let seq = 0;
function part(p: Partial<Part>): Part {
  return {
    id: String(++seq),
    name: 'パーツ',
    category: 'その他',
    material: '',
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
  part({ name: '19mmオールアルミベアリングローラー', category: 'ローラー' }),
  part({ name: 'FRPリヤワイドステー', category: 'ステー' }),
  part({ name: 'カーボンマルチワイドステー', category: 'ステー', memo: '予備あり' }),
  part({ name: 'ハイパーダッシュ3', category: 'モーター' }),
];
const all = { category: 'all', query: '' } as const;

describe('filterParts', () => {
  it('条件なしで全件', () => expect(filterParts(parts, all)).toHaveLength(4));
  it('カテゴリ', () => expect(filterParts(parts, { ...all, category: 'ステー' })).toHaveLength(2));
  it('検索：全角半角・カタカナひらがな・メモも対象', () => {
    expect(filterParts(parts, { ...all, query: 'ｆｒｐ' })).toHaveLength(1);
    expect(filterParts(parts, { ...all, query: 'かーぼん' })).toHaveLength(1);
    expect(filterParts(parts, { ...all, query: '予備' })).toHaveLength(1);
  });
  it('複合条件', () => expect(filterParts(parts, { category: 'ステー', query: 'frp' })).toHaveLength(1));
});

describe('helpers', () => {
  it('formatYen', () => expect(formatYen(12345)).toBe('¥12,345'));
  it('normalizeForSearch', () => expect(normalizeForSearch('ア イ')).toBe('あい'));
});
