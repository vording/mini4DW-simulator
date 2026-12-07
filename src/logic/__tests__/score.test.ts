import { describe, expect, it } from 'vitest';
import { buildScores, weightBreakdown } from '../score';
import { computeBuildStats } from '../build';
import { createDefaultData, emptyBuild } from '../../storage/defaults';

const data = createDefaultData();
const base = data.builds[0];

describe('weightBreakdown', () => {
  it('カテゴリごとに合計し、合計は総重量と一致', () => {
    const items = weightBreakdown(base, data.parts);
    const total = items.reduce((a, b) => a + b.value, 0);
    expect(total).toBeCloseTo(computeBuildStats(base, data.parts).weightG, 5);
    expect(items[0].label).toBe('電池'); // 46g が最大
    expect(items.find((i) => i.label === 'ローラー')!.value).toBeCloseTo(4);
  });
  it('空なら空配列', () => expect(weightBreakdown(emptyBuild('x'), data.parts)).toEqual([]));
});

describe('buildScores', () => {
  it('0〜100 に収まる', () => {
    const stats = computeBuildStats(base, data.parts);
    const scores = buildScores(stats, { ok: 8, ng: 0, pending: 0, allOk: true });
    expect(scores).toHaveLength(6);
    for (const s of scores) {
      expect(s).not.toBeNull();
      expect(s!).toBeGreaterThanOrEqual(0);
      expect(s!).toBeLessThanOrEqual(100);
    }
    expect(scores[2]).toBe(stats.corner);
    expect(scores[3]).toBe(stats.stability);
    expect(scores[5]).toBe(100);
  });
  it('計算できない項目は null', () => {
    const stats = computeBuildStats(emptyBuild('x'), data.parts);
    const scores = buildScores(stats, { ok: 1, ng: 0, pending: 7, allOk: false });
    expect(scores[0]).toBeNull();
    expect(scores[1]).toBeNull();
    expect(scores[2]).toBeNull();
    expect(scores[4]).toBeNull();
  });
});
