import type { BuildSlots, MachineBuild, Part } from '../types';
import { chassisFamily } from './chassisShape';
import { DEFAULT_MOTOR_POS } from './cog';
import { specValue } from './parts';

/**
 * シャーシとモーター・ギヤの取り付けの相性。
 * ミッドシップ（MS・MA・ME など）は両軸モーターと両軸用ギヤ、それ以外は片軸モーターと片軸シャーシ用ギヤ。
 */
export function requiredShafts(chassis: Part | undefined): 1 | 2 | null {
  if (!chassis) return null;
  return chassisFamily(specValue(chassis.spec, 'motorPosPct') ?? DEFAULT_MOTOR_POS) === 'mid' ? 2 : 1;
}

const shaftLabel = (n: number) => (n === 2 ? '両軸' : '片軸');

/** このシャーシに付かなければ理由を返す（モーター・ギヤ以外、または判定できなければ null） */
export function fitIssue(part: Part, chassis: Part | undefined): string | null {
  if (part.category !== 'モーター' && part.category !== 'ギア') return null;
  const need = requiredShafts(chassis);
  const has = specValue(part.spec, 'shafts');
  if (need === null || has === null || has === need) return null;
  const what = part.category === 'モーター' ? `${shaftLabel(has)}モーター` : `${shaftLabel(has)}シャーシ用ギヤ`;
  return `「${part.name}」は${what}のため、${chassis!.name}（${shaftLabel(need)}）には付きません`;
}

export function buildFitIssues(build: MachineBuild, parts: Part[]): string[] {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const chassis = build.slots.chassis ? byId.get(build.slots.chassis) : undefined;
  return [build.slots.motor, build.slots.gear]
    .map((id) => (id ? byId.get(id) : undefined))
    .filter((p): p is Part => !!p)
    .map((p) => fitIssue(p, chassis))
    .filter((x): x is string => x !== null);
}

/**
 * シャーシを付け替えるときに、付かなくなるモーター・ギヤを付くものに置き換えたスロットを返す。
 * モーターは回転数の近いもの、ギヤはギヤ比の近いものを選ぶ。
 */
export function swapChassis(slots: BuildSlots, chassisId: string | null, parts: Part[]): BuildSlots {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const chassis = chassisId ? byId.get(chassisId) : undefined;
  const next: BuildSlots = { ...slots, chassis: chassisId };
  const replace = (key: 'motor' | 'gear', specKey: string) => {
    const cur = next[key] ? byId.get(next[key]!) : undefined;
    if (!cur || fitIssue(cur, chassis) === null) return;
    const target = specValue(cur.spec, specKey) ?? 0;
    const candidates = parts.filter((p) => p.category === cur.category && fitIssue(p, chassis) === null);
    if (candidates.length === 0) return;
    const best = candidates.reduce((a, b) =>
      Math.abs((specValue(b.spec, specKey) ?? 0) - target) < Math.abs((specValue(a.spec, specKey) ?? 0) - target) ? b : a,
    );
    next[key] = best.id;
  };
  replace('motor', 'rpm');
  replace('gear', 'ratio');
  return next;
}
