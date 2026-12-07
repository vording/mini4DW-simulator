import type { MachineBuild, MachineSpec, Part } from '../types';
import { equippedIds, specValue } from './parts';
import { simulateStraight, theoreticalTopSpeedKmh, type AccelResult } from './accel';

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
  /** 未所持の装着パーツ（同じパーツは必要数をまとめる） */
  missing: { part: Part; needed: number; shortage: number }[];
  /** 未所持パーツを揃える費用（単価未入力は除く） */
  missingCost: number;
  missingUnpriced: number;
  /** シミュレーションに足りない情報 */
  warnings: string[];
  motorName: string;
  batteryName: string;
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

  // 必要数と所持数
  const needed = new Map<string, number>();
  for (const id of ids) needed.set(id, (needed.get(id) ?? 0) + 1);
  const missing: BuildStats['missing'] = [];
  let missingCost = 0;
  let missingUnpriced = 0;
  for (const [id, n] of needed) {
    const p = byId.get(id)!;
    const shortage = Math.max(0, n - p.ownedQty);
    if (shortage > 0) {
      missing.push({ part: p, needed: n, shortage });
      if (p.unitPrice === null) missingUnpriced++;
      else missingCost += p.unitPrice * shortage;
    }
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

  const topSpeedKmh = theoreticalTopSpeedKmh(rpm, ratio, diameter, voltage);
  const accel =
    rpm !== null && torque !== null && ratio !== null && diameter !== null && voltage !== null && weightG > 0
      ? simulateStraight(
          { rpm, stallTorqueMNm: torque, gearRatio: ratio, tireDiameterMm: diameter, massG: weightG, voltage },
          ACCEL_DISTANCE_M,
        )
      : null;

  // 寸法
  const chassis = get(s.chassis);
  const fromChassis = (key: string): Dim => {
    const v = chassis ? specValue(chassis.spec, key) : null;
    return v === null ? { value: null, source: 'unknown' } : { value: v, source: 'auto' };
  };
  const stayWidth = (stayId: string | null, rollerIds: string[]): number | null => {
    const stay = get(stayId);
    const mount = stay ? specValue(stay.spec, 'mountWidthMm') : null;
    const diameters = rollerIds.map((id) => (get(id) ? specValue(get(id)!.spec, 'diameterMm') : null));
    if (mount === null || diameters.length === 0 || diameters.some((d) => d === null)) return null;
    return mount + Math.max(...(diameters as number[]));
  };
  const widths = [stayWidth(s.frontStay, s.frontRollers), stayWidth(s.rearStay, s.rearRollers)].filter(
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
    rollerCount: (s.frontRollers.length + s.rearRollers.length) * 2,
    missing,
    missingCost,
    missingUnpriced,
    warnings,
    motorName: motor?.name ?? '',
    batteryName: battery?.name ?? '',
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
    },
    motor: stats.motorName,
    battery: stats.batteryName,
  };
}
