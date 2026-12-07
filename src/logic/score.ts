import type { BuildStats } from './build';
import type { CheckSummary } from './regulation';
import type { MachineBuild, Part, PartCategory } from '../types';
import { equippedIds } from './parts';

export const SCORE_AXES = ['最高速', '加速', '軽さ', '車検', '所持率'] as const;

const clamp = (v: number) => Math.max(0, Math.min(100, v));
const lerpScore = (v: number, worst: number, best: number) => clamp(((v - worst) / (best - worst)) * 100);

/**
 * レーダーチャート用の目安スコア（0〜100）。固定の基準で正規化する。
 * - 最高速：10km/h → 0、40km/h → 100
 * - 加速：20m 到達 8秒 → 0、3秒 → 100
 * - 軽さ：220g → 0、90g → 100
 * - 車検：OK 項目の割合
 * - 所持率：装着パーツのうち手持ちで足りている割合
 */
export function buildScores(stats: BuildStats, check: CheckSummary, totalEquipped: number): (number | null)[] {
  const top = stats.topSpeedKmh;
  const t20 = stats.accel?.timeToDistance ?? null;
  const shortage = stats.missing.reduce((a, m) => a + m.shortage, 0);
  return [
    top === null ? null : lerpScore(top, 10, 40),
    t20 === null ? null : lerpScore(t20, 8, 3),
    stats.weightG > 0 ? lerpScore(stats.weightG, 220, 90) : null,
    clamp((check.ok / (check.ok + check.ng + check.pending)) * 100),
    totalEquipped > 0 ? clamp(((totalEquipped - shortage) / totalEquipped) * 100) : null,
  ];
}

/** カテゴリ別の重量内訳（重量の大きい順） */
export function weightBreakdown(build: MachineBuild, parts: Part[]): { label: string; value: number }[] {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const sums = new Map<PartCategory | 'その他（追加重量）', number>();
  for (const id of equippedIds(build.slots)) {
    const p = byId.get(id);
    if (!p || p.weightG === null) continue;
    sums.set(p.category, (sums.get(p.category) ?? 0) + p.weightG);
  }
  if (build.extraWeightG > 0) sums.set('その他（追加重量）', build.extraWeightG);
  return [...sums.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}
