import type { BuildSlots, Course, MachineBuild, Part, PartCategory } from '../types';
import { computeBuildStats, toMachineSpec, type BuildStats } from './build';
import { centerOfGravity, type CenterOfGravity } from './cog';
import { courseOutRisk, jumpRisk, simulateLap, type LapResult, type Risk } from './course';
import { checkMachine, summarize } from './regulation';
import { equippedIds, rollerIds, rollerKey, sideRollers, specValue } from './parts';
import { fitIssue, swapChassis } from './compat';
import type { RegulationSet } from '../types';

/** 構成の総合評価（1周タイム・重心・危険度まで） */
export interface Evaluation {
  stats: BuildStats;
  lap: LapResult | null;
  cog: CenterOfGravity | null;
  jump: Risk | null;
  courseOut: Risk | null;
}

export function evaluateBuild(build: MachineBuild, parts: Part[], course: Course): Evaluation {
  const stats = computeBuildStats(build, parts);
  const lap = stats.accelParams ? simulateLap(stats.accelParams, course, { corner: stats.corner, stability: stats.stability }) : null;
  const cog = centerOfGravity(build, parts);
  return {
    stats,
    lap,
    cog,
    jump: jumpRisk(lap?.jumpSpeed ?? null, course, stats.stability, cog?.heightMm ?? null, stats.weightG),
    courseOut: courseOutRisk(lap?.cornerEntrySpeed ?? null, stats.corner, stats.stability),
  };
}

// ---------- ギヤ比の最適値 ----------
export interface GearOption {
  part: Part;
  ratio: number;
  lapTime: number | null;
  time20: number | null;
  current: boolean;
}

export interface GearAdvice {
  options: GearOption[];
  /** 手持ち・登録済みのギヤのうち 1周タイムが最も速いもの */
  best: GearOption | null;
  /** 3.0〜6.0 を 0.05 刻みで探した理論上の最適ギヤ比 */
  idealRatio: number | null;
  idealLapTime: number | null;
}

export function adviseGear(build: MachineBuild, parts: Part[], course: Course): GearAdvice {
  const chassis = parts.find((p) => p.id === build.slots.chassis);
  const gears = parts.filter((p) => p.category === 'ギア' && (specValue(p.spec, 'ratio') ?? 0) > 0 && fitIssue(p, chassis) === null);
  const options: GearOption[] = gears.map((g) => {
    const e = evaluateBuild({ ...build, slots: { ...build.slots, gear: g.id } }, parts, course);
    return {
      part: g,
      ratio: specValue(g.spec, 'ratio')!,
      lapTime: e.lap?.lapTime ?? null,
      time20: e.stats.accel?.timeToDistance ?? null,
      current: build.slots.gear === g.id,
    };
  });
  options.sort((a, b) => a.ratio - b.ratio);
  const timed = options.filter((o) => o.lapTime !== null);
  const best = timed.length > 0 ? timed.reduce((a, b) => (b.lapTime! < a.lapTime! ? b : a)) : null;

  // 理論上の最適値（ギヤの重量差は無視して、ギヤ比だけを変える）
  const stats = computeBuildStats(build, parts);
  let idealRatio: number | null = null;
  let idealLapTime: number | null = null;
  if (stats.accelParams) {
    for (let r = 3.0; r <= 6.0001; r += 0.05) {
      const lap = simulateLap({ ...stats.accelParams, gearRatio: r }, course, { corner: stats.corner, stability: stats.stability });
      if (lap && (idealLapTime === null || lap.lapTime < idealLapTime)) {
        idealLapTime = lap.lapTime;
        idealRatio = Math.round(r * 100) / 100;
      }
    }
  }
  return { options, best, idealRatio, idealLapTime };
}

// ---------- パーツごとの効果ランキング ----------
export interface EffectCandidate {
  part: Part;
  /** 何をするか（例：「モーターを交換」「追加」） */
  action: string;
  slots: BuildSlots;
  dLap: number | null;
  dStability: number;
  dCorner: number | null;
  dWeight: number;
  /** 車検で NG が出る */
  regulationNg: boolean;
}

const SINGLE_BY_CATEGORY: Partial<Record<PartCategory, keyof BuildSlots>> = {
  シャーシ: 'chassis',
  モーター: 'motor',
  ギア: 'gear',
  タイヤ: 'tire',
  電池: 'battery',
};

/**
 * 今の構成に対して、パーツを1つ入れ替える・足すと何が変わるかを全パーツについて計算する。
 * - シャーシ・モーター・ギヤ・タイヤ・電池：交換
 * - ステー：前後とも交換 ／ ローラー：今の段数のまま全部交換（なければ前後1段ずつ）
 * - ベアリング・ブレーキ・マスダンパー・その他：1個追加 ／ ボディ：今のボディと交換
 */
export function rankEffects(build: MachineBuild, parts: Part[], course: Course, reg: RegulationSet): EffectCandidate[] {
  const ref = evaluateBuild(build, parts, course);
  const byId = new Map(parts.map((p) => [p.id, p]));
  const current = new Set(equippedIds(build.slots));
  const chassis = build.slots.chassis ? byId.get(build.slots.chassis) : undefined;
  const out: EffectCandidate[] = [];

  for (const part of parts) {
    const s = build.slots;
    let slots: BuildSlots | null = null;
    let action = '';
    const single = SINGLE_BY_CATEGORY[part.category];
    if (fitIssue(part, chassis) !== null) continue;
    if (single === 'chassis') {
      if (s.chassis === part.id) continue;
      slots = swapChassis(s, part.id, parts);
      const swapped = slots.motor !== s.motor || slots.gear !== s.gear;
      action = swapped ? '交換（モーター・ギヤも付け替え）' : s.chassis ? '交換' : '装着';
    } else if (single) {
      if (s[single] === part.id) continue;
      slots = { ...s, [single]: part.id };
      action = s[single] ? '交換' : '装着';
    } else if (part.category === 'ステー') {
      if ([...s.frontStays, ...s.rearStays].every((id) => id === part.id) && s.frontStays.length > 0) continue;
      slots = { ...s, frontStays: [part.id], rearStays: [part.id] };
      action = '前後に交換';
    } else if (part.category === 'ローラー') {
      // 今付いている段をすべてこのローラーにする（何も付いていない側は下段に付ける）
      const all = [...rollerIds(s, 'front'), ...rollerIds(s, 'rear')];
      if (all.length > 0 && all.every((id) => id === part.id)) continue;
      slots = { ...s };
      for (const side of ['front', 'rear'] as const) {
        const tiers = sideRollers(s, side).map((r) => r.tier);
        for (const t of tiers.length > 0 ? tiers : (['Lower'] as const)) slots[rollerKey(side, t)] = part.id;
      }
      action = '全部交換';
    } else if (part.category === 'ボディ') {
      if (s.others.includes(part.id)) continue;
      const rest = s.others.filter((id) => byId.get(id)?.category !== 'ボディ');
      slots = { ...s, others: [...rest, part.id] };
      action = rest.length < s.others.length ? '交換' : '装着';
    } else {
      if (current.has(part.id) && part.category !== 'マスダンパー') continue;
      slots = { ...s, others: [...s.others, part.id] };
      action = '追加';
    }
    const e = evaluateBuild({ ...build, slots }, parts, course);
    const ng = summarize(checkMachine(toMachineSpec(e.stats), reg)).ng > 0;
    out.push({
      part,
      action,
      slots,
      dLap: e.lap && ref.lap ? e.lap.lapTime - ref.lap.lapTime : null,
      dStability: e.stats.stability - ref.stats.stability,
      dCorner: e.stats.corner !== null && ref.stats.corner !== null ? e.stats.corner - ref.stats.corner : null,
      dWeight: e.stats.weightG - ref.stats.weightG,
      regulationNg: ng,
    });
  }
  return out;
}

export type RankMetric = 'lap' | 'stability' | 'corner';

/** 指標でよい順に並べる（変化のないものは除く） */
export function sortEffects(list: EffectCandidate[], metric: RankMetric): EffectCandidate[] {
  const key = (c: EffectCandidate) =>
    metric === 'lap' ? (c.dLap === null ? Infinity : c.dLap) : metric === 'stability' ? -c.dStability : c.dCorner === null ? Infinity : -c.dCorner;
  return list
    .filter((c) => {
      const k = key(c);
      return Number.isFinite(k) && k < -1e-6;
    })
    .sort((a, b) => key(a) - key(b));
}

// ---------- 改造の手間・費用 ----------
/** カテゴリ別の作業時間の目安（分） */
export const WORK_MINUTES: Record<PartCategory, number> = {
  シャーシ: 60,
  モーター: 5,
  ギア: 15,
  タイヤ: 5,
  電池: 1,
  ローラー: 10,
  ステー: 20,
  ベアリング: 20,
  ブレーキ: 15,
  マスダンパー: 15,
  ボディ: 20,
  その他: 15,
};

export interface ChangeItem {
  category: PartCategory;
  /** 外すパーツ名（追加のみなら null） */
  from: string | null;
  /** 付けるパーツ名（外すだけなら null） */
  to: string | null;
  minutes: number;
  /** 付ける個数と価格（単価未入力なら null） */
  qty: number;
  cost: number | null;
}

export interface ModificationPlan {
  changes: ChangeItem[];
  minutes: number;
  /** 手間の目安 1〜3 */
  effort: 1 | 2 | 3;
  /** 付けるパーツの価格の合計（単価未入力は除く） */
  cost: number;
  unpriced: number;
}

function slotItems(slots: BuildSlots, byId: Map<string, Part>) {
  const map = new Map<string, number>();
  for (const id of equippedIds(slots)) if (byId.has(id)) map.set(id, (map.get(id) ?? 0) + 1);
  return map;
}

/**
 * ベースの構成（なければ空の状態）から今の構成にするための変更点・作業時間・付けるパーツの費用。
 * 同じカテゴリで外すものと付けるものは「交換」としてまとめる。
 */
export function planModification(build: MachineBuild, base: MachineBuild | null, parts: Part[]): ModificationPlan {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const now = slotItems(build.slots, byId);
  const before = base ? slotItems(base.slots, byId) : new Map<string, number>();
  const added: { part: Part; n: number }[] = [];
  const removed: { part: Part; n: number }[] = [];
  for (const [id, n] of now) {
    const d = n - (before.get(id) ?? 0);
    if (d > 0) added.push({ part: byId.get(id)!, n: d });
  }
  for (const [id, n] of before) {
    const d = n - (now.get(id) ?? 0);
    if (d > 0) removed.push({ part: byId.get(id)!, n: d });
  }

  const changes: ChangeItem[] = [];
  let cost = 0;
  let unpriced = 0;
  const price = (part: Part, qty: number) => {
    if (part.unitPrice === null) {
      unpriced++;
      return null;
    }
    cost += part.unitPrice * qty;
    return part.unitPrice * qty;
  };
  const minutesFor = (category: PartCategory, n: number) => WORK_MINUTES[category] * (category === 'ローラー' ? Math.ceil(n / 2) : 1);

  for (const a of added) {
    const r = removed.findIndex((x) => x.part.category === a.part.category);
    const from = r >= 0 ? removed.splice(r, 1)[0].part.name : null;
    changes.push({ category: a.part.category, from, to: a.part.name, minutes: minutesFor(a.part.category, a.n), qty: a.n, cost: price(a.part, a.n) });
  }
  for (const r of removed) {
    changes.push({ category: r.part.category, from: r.part.name, to: null, minutes: Math.ceil(minutesFor(r.part.category, r.n) / 2), qty: 0, cost: 0 });
  }
  const minutes = changes.reduce((a, c) => a + c.minutes, 0);
  return { changes, minutes, effort: minutes <= 30 ? 1 : minutes <= 90 ? 2 : 3, cost, unpriced };
}
