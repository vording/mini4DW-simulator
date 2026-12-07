import type { MachineBuild, MachineSpec, Part } from '../types';
import { equippedIds, rollerIds, specValue } from './parts';
import { buildFitIssues } from './compat';
import { DEFAULT_ACCEL, simulateStraight, theoreticalTopSpeedKmh, type AccelParams, type AccelResult } from './accel';

export type DimSource = 'override' | 'auto' | 'unknown';

export interface Dim {
  value: number | null;
  source: DimSource;
}

export interface BuildStats {
  /** 総重量(g)。重量未入力のパーツは 0 として足す */
  weightG: number;
  /** 重量が未入力の装着パーツ名 */
  unweighedParts: string[];
  topSpeedKmh: number | null;
  accel: AccelResult | null;
  dims: { lengthMm: Dim; widthMm: Dim; heightMm: Dim; groundClearanceMm: Dim };
  rollerCount: number;
  /** タイヤの外径・幅（レギュレーション用） */
  tire: { diameterMm: number | null; widthMm: number | null };
  /** シャーシに付かないパーツ（片軸・両軸の違いなど） */
  fitIssues: string[];
  /** 装着パーツの一覧（同じパーツは個数をまとめる） */
  partList: { part: Part; qty: number }[];
  /** 装着パーツの価格の合計（単価未入力は除く） */
  cost: number;
  /** 単価未入力のパーツの種類数 */
  unpriced: number;
  /** シミュレーションに足りない情報 */
  warnings: string[];
  motorName: string;
  batteryName: string;
  /** シミュレーションに使った係数（パーツの効果を反映したもの） */
  factors: DriveFactors;
  /** 走行計算の入力（足りない情報があれば null） */
  accelParams: AccelParams | null;
  /** 安定性の目安（0〜100）。ジャンプ・着地での安定 */
  stability: number;
  /** コーナーの目安（0〜100）。ローラーが付いていなければ null */
  corner: number | null;
}

export interface DriveFactors {
  /** 駆動効率（0〜1） */
  efficiency: number;
  /** 転がり抵抗係数 */
  rollingResistance: number;
  /** 空気抵抗 Cd×A (m²) */
  dragArea: number;
  /** タイヤのグリップ。不明なら null（空転を考えない） */
  grip: number | null;
}

/** 安定性・コーナーの基準値（パーツの効果 pt をこれに足す） */
export const STABILITY_BASE = 40;
export const CORNER_BASE = 50;
const MAX_EFFICIENCY = 0.9;

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));

/**
 * マスダンパーの付け位置による効きの倍率。中央（50%）で 0.8、前軸・後軸より外側ほど大きく最大 1.3。
 * 前後の端に付けるほどジャンプの着地でマシンの跳ねを抑えやすい。
 */
export function massDamperFactor(posPct: number | null): number {
  if (posPct === null) return 1;
  return Math.min(1.3, 0.8 + (0.4 * Math.abs(posPct - 50)) / 50);
}

/** 効果パーツの安定性 pt（マスダンパーは付け位置で補正） */
export function effectStability(p: Part): number {
  const v = specValue(p.spec, 'stabilityPt') ?? 0;
  return p.category === 'マスダンパー' ? v * massDamperFactor(specValue(p.spec, 'posPct')) : v;
}

export const ACCEL_DISTANCE_M = 20;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeBuildStats(build: MachineBuild, parts: Part[]): BuildStats {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const get = (id: string | null) => (id ? byId.get(id) : undefined);
  const s = build.slots;
  const warnings: string[] = [];

  // 重量
  const ids = equippedIds(s).filter((id) => byId.has(id));
  let weightG = build.extraWeightG;
  const unweighed = new Set<string>();
  for (const id of ids) {
    const p = byId.get(id)!;
    if (p.weightG === null) unweighed.add(p.name);
    else weightG += p.weightG;
  }
  weightG = round1(weightG);

  // 個数と価格
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const partList = [...counts].map(([id, qty]) => ({ part: byId.get(id)!, qty }));
  let cost = 0;
  let unpriced = 0;
  for (const { part, qty } of partList) {
    if (part.unitPrice === null) unpriced++;
    else cost += part.unitPrice * qty;
  }

  // 駆動系
  const motor = get(s.motor);
  const gear = get(s.gear);
  const tire = get(s.tire);
  const battery = get(s.battery);
  const rpm = motor ? specValue(motor.spec, 'rpm') : null;
  const torque = motor ? specValue(motor.spec, 'stallTorqueMNm') : null;
  const ratio = gear ? specValue(gear.spec, 'ratio') : null;
  const diameter = tire ? specValue(tire.spec, 'diameterMm') : null;
  const voltage = battery ? specValue(battery.spec, 'voltage') : null;

  if (!motor) warnings.push('モーターが未装着です');
  else if (rpm === null) warnings.push(`「${motor.name}」の回転数が未入力です`);
  if (motor && torque === null) warnings.push(`「${motor.name}」のトルクが未入力です（加速を計算できません）`);
  if (!gear) warnings.push('ギアが未装着です');
  else if (ratio === null) warnings.push(`「${gear.name}」のギア比が未入力です`);
  if (!tire) warnings.push('タイヤが未装着です');
  else if (diameter === null) warnings.push(`「${tire.name}」の直径が未入力です`);
  if (!battery) warnings.push('電池が未装着です');
  else if (voltage === null) warnings.push(`「${battery.name}」の電圧が未入力です`);
  if (unweighed.size > 0) {
    const names = [...unweighed];
    warnings.push(
      names.length <= 3
        ? `重量が未入力のパーツがあります（${names.join('、')}）`
        : `重量が未入力のパーツが${names.length}種類あります（${names.slice(0, 3).join('、')} など）`,
    );
  }

  // パーツの効果
  const chassisPart = get(s.chassis);
  const val = (p: Part | undefined, key: string) => (p ? specValue(p.spec, key) : null);
  const equipped = ids.map((id) => byId.get(id)!);
  const sum = (key: string, list: Part[]) => list.reduce((a, p) => a + (specValue(p.spec, key) ?? 0), 0);
  const bearings = equipped.filter((p) => p.spec.kind === 'bearing');
  const effects = equipped.filter((p) => p.spec.kind === 'effect' || p.spec.kind === 'body');
  const body = equipped.find((p) => p.spec.kind === 'body');
  const efficiencyPct = (val(chassisPart, 'efficiencyPct') ?? DEFAULT_ACCEL.efficiency * 100) + sum('efficiencyGainPct', bearings);
  const factors: DriveFactors = {
    efficiency: Math.min(MAX_EFFICIENCY, efficiencyPct / 100),
    rollingResistance: DEFAULT_ACCEL.rollingResistance * ((val(tire, 'rollingPct') ?? 100) / 100),
    dragArea: DEFAULT_ACCEL.dragArea * ((val(body, 'dragPct') ?? 100) / 100),
    grip: val(tire, 'grip'),
  };

  const topSpeedKmh = theoreticalTopSpeedKmh(rpm, ratio, diameter, voltage);
  const accelParams: AccelParams | null =
    rpm !== null && torque !== null && ratio !== null && diameter !== null && voltage !== null && weightG > 0
      ? {
          rpm,
          stallTorqueMNm: torque,
          gearRatio: ratio,
          tireDiameterMm: diameter,
          massG: weightG,
          voltage,
          efficiency: factors.efficiency,
          rollingResistance: factors.rollingResistance,
          dragArea: factors.dragArea,
          grip: factors.grip ?? undefined,
        }
      : null;
  const accel = accelParams ? simulateStraight(accelParams, ACCEL_DISTANCE_M) : null;

  // 安定性：基準 + シャーシ補正 + ブレーキ・マスダンパー・ボディなどの効果 + ローラーの段数
  const front = rollerIds(s, 'front');
  const rear = rollerIds(s, 'rear');
  const extraTiers = Math.max(0, front.length - 1) + Math.max(0, rear.length - 1);
  const stability = clamp100(
    STABILITY_BASE +
      (val(chassisPart, 'stabilityPt') ?? 0) +
      effects.reduce((a, p) => a + effectStability(p), 0) +
      Math.min(extraTiers, 3) * 3,
  );

  // コーナー：ローラーの摩擦（小さいほど良い）と径（大きいほど良い）、効果 pt、重さ
  const rollerParts = [...front, ...rear].map((id) => byId.get(id)).filter((p): p is Part => !!p);
  let corner: number | null = null;
  if (rollerParts.length > 0) {
    const avg = (key: string, fallback: number) =>
      rollerParts.reduce((a, p) => a + (specValue(p.spec, key) ?? fallback), 0) / rollerParts.length;
    const friction = avg('frictionPct', 100);
    const dia = avg('diameterMm', 13);
    corner = clamp100(
      CORNER_BASE + (100 - friction) * 0.35 + (dia - 13) * 1.5 + sum('cornerPt', effects) - Math.max(0, weightG - 140) * 0.15,
    );
  }

  // 寸法
  const chassis = chassisPart;
  const fromChassis = (key: string): Dim => {
    const v = chassis ? specValue(chassis.spec, key) : null;
    return v === null ? { value: null, source: 'unknown' } : { value: v, source: 'auto' };
  };
  // ステーを重ねたときは、いちばん幅の広いステーにローラーを付けるとみなす
  const stayWidth = (stayIds: string[], rollerIds: string[]): number | null => {
    const mounts = stayIds.map((id) => (get(id) ? specValue(get(id)!.spec, 'mountWidthMm') : null)).filter((m): m is number => m !== null);
    const mount = mounts.length > 0 ? Math.max(...mounts) : null;
    const diameters = rollerIds.map((id) => (get(id) ? specValue(get(id)!.spec, 'diameterMm') : null));
    if (mount === null || diameters.length === 0 || diameters.some((d) => d === null)) return null;
    return mount + Math.max(...(diameters as number[]));
  };
  const widths = [stayWidth(s.frontStays, front), stayWidth(s.rearStays, rear)].filter(
    (w): w is number => w !== null,
  );
  const autoWidth: Dim = widths.length > 0 ? { value: round1(Math.max(...widths)), source: 'auto' } : { value: null, source: 'unknown' };
  const withOverride = (auto: Dim, override: number | null): Dim =>
    override !== null ? { value: override, source: 'override' } : auto;

  return {
    weightG,
    unweighedParts: [...unweighed],
    topSpeedKmh,
    accel,
    dims: {
      lengthMm: withOverride(fromChassis('lengthMm'), build.overrides.lengthMm),
      widthMm: withOverride(autoWidth, build.overrides.widthMm),
      heightMm: withOverride(fromChassis('heightMm'), build.overrides.heightMm),
      groundClearanceMm: withOverride(fromChassis('groundClearanceMm'), build.overrides.groundClearanceMm),
    },
    rollerCount: (front.length + rear.length) * 2,
    tire: { diameterMm: diameter, widthMm: val(tire, 'widthMm') },
    fitIssues: buildFitIssues(build, parts),
    partList,
    cost,
    unpriced,
    warnings,
    motorName: motor?.name ?? '',
    batteryName: battery?.name ?? '',
    factors,
    accelParams,
    stability,
    corner,
  };
}

/** レギュレーションチェック用の諸元に変換 */
export function toMachineSpec(stats: BuildStats): MachineSpec {
  return {
    values: {
      lengthMm: stats.dims.lengthMm.value,
      widthMm: stats.dims.widthMm.value,
      heightMm: stats.dims.heightMm.value,
      groundClearanceMm: stats.dims.groundClearanceMm.value,
      weightG: stats.weightG > 0 ? stats.weightG : null,
      rollerCount: stats.rollerCount,
      tireDiameterMm: stats.tire.diameterMm,
      tireWidthMm: stats.tire.widthMm,
    },
    motor: stats.motorName,
    battery: stats.batteryName,
    fitIssues: stats.fitIssues,
  };
}
