import type { MachineBuild, Part, PartCategory } from '../types';
import { sideRollers, specValue, TIER_HEIGHT_MM } from './parts';

/**
 * 重心の位置（目安）。
 * 前後位置は前軸 0 〜 後軸 100 の %（マイナスは前軸より前、100 超は後軸より後ろ）、高さは地面からの mm。
 * 各パーツの位置は一般的な取り付け位置の目安で、モーター・ギヤはシャーシの「モーター位置」に従う。
 */
export interface CenterOfGravity {
  xPct: number;
  heightMm: number;
  /** 重量の分かっているパーツの合計（g） */
  massG: number;
}

/** 前後位置・高さの目安（カテゴリ別、スロットが決まっていないもの） */
const OTHER_POS: Record<PartCategory, { x: number; h: number }> = {
  シャーシ: { x: 50, h: 12 },
  モーター: { x: 95, h: 14 },
  ギア: { x: 95, h: 12 },
  タイヤ: { x: 50, h: 13 },
  電池: { x: 45, h: 16 },
  ローラー: { x: 50, h: 10 },
  ステー: { x: 50, h: 10 },
  ベアリング: { x: 50, h: 13 },
  ブレーキ: { x: 112, h: 4 },
  マスダンパー: { x: 70, h: 9 },
  ボディ: { x: 45, h: 30 },
  その他: { x: 50, h: 12 },
};

export const DEFAULT_MOTOR_POS = 95;
export const DEFAULT_WHEELBASE = 82;
export const DEFAULT_CHASSIS_LENGTH = 158;
export const DEFAULT_BATTERY_POS = 45;
export const DEFAULT_BATTERY_HEIGHT = 16;

/** シャーシの配置（図と重心の計算で共通に使う） */
export interface ChassisLayout {
  lengthMm: number;
  wheelbaseMm: number;
  widthMm: number;
  motorPosPct: number;
  batteryPosPct: number;
  batteryHeightMm: number;
  treadFrontMm: number;
  treadRearMm: number;
  kitGearRatio: number | null;
  /** 前軸からシャーシ前端までの長さ（%、マイナス） */
  frontEndPct: number;
  /** 前軸からシャーシ後端まで（%、100 超） */
  rearEndPct: number;
}

export function chassisLayout(chassis: Part | undefined): ChassisLayout {
  const v = (k: string, d: number) => (chassis && specValue(chassis.spec, k)) ?? d;
  const lengthMm = v('lengthMm', DEFAULT_CHASSIS_LENGTH);
  const wheelbaseMm = Math.min(v('wheelbaseMm', DEFAULT_WHEELBASE), lengthMm - 10);
  const overhang = (lengthMm - wheelbaseMm) / 2;
  return {
    lengthMm,
    wheelbaseMm,
    widthMm: v('widthMm', 52),
    motorPosPct: v('motorPosPct', DEFAULT_MOTOR_POS),
    batteryPosPct: v('batteryPosPct', DEFAULT_BATTERY_POS),
    batteryHeightMm: v('batteryHeightMm', DEFAULT_BATTERY_HEIGHT),
    treadFrontMm: v('treadFrontMm', 64),
    treadRearMm: v('treadRearMm', v('treadFrontMm', 64)),
    kitGearRatio: chassis ? specValue(chassis.spec, 'kitGearRatio') : null,
    frontEndPct: (-overhang / wheelbaseMm) * 100,
    rearEndPct: 100 + (overhang / wheelbaseMm) * 100,
  };
}

export function centerOfGravity(build: MachineBuild, parts: Part[]): CenterOfGravity | null {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const s = build.slots;
  const lay = chassisLayout(s.chassis ? byId.get(s.chassis) : undefined);
  const motorPos = lay.motorPosPct;
  const tire = s.tire ? byId.get(s.tire) : undefined;
  const axleH = ((tire && specValue(tire.spec, 'diameterMm')) ?? 26) / 2;
  // ステー・ローラーはシャーシの前端・後端に付く（ホイールベースが短いほど前後に張り出す）
  const stayF = lay.frontEndPct;
  const stayR = lay.rearEndPct;

  const items: { w: number; x: number; h: number }[] = [];
  const put = (id: string | null, x: number, h: number) => {
    const p = id ? byId.get(id) : undefined;
    if (p && p.weightG !== null && p.weightG > 0) items.push({ w: p.weightG, x, h });
  };
  put(s.chassis, 50, Math.max(6, lay.batteryHeightMm - 4));
  put(s.motor, motorPos, 14);
  put(s.gear, motorPos, 12);
  put(s.tire, 50, axleH);
  put(s.battery, lay.batteryPosPct, lay.batteryHeightMm);
  s.frontStays.forEach((id, i) => put(id, stayF, 10 + i * 2));
  s.rearStays.forEach((id, i) => put(id, stayR, 10 + i * 2));
  // ローラーは左右で2個。上段ほど高い位置
  for (const { tier, id } of sideRollers(s, 'front')) {
    put(id, stayF - 3, TIER_HEIGHT_MM[tier]);
    put(id, stayF - 3, TIER_HEIGHT_MM[tier]);
  }
  for (const { tier, id } of sideRollers(s, 'rear')) {
    put(id, stayR + 3, TIER_HEIGHT_MM[tier]);
    put(id, stayR + 3, TIER_HEIGHT_MM[tier]);
  }
  for (const id of s.others) {
    const p = byId.get(id);
    if (!p) continue;
    const pos = specValue(p.spec, 'posPct');
    if (p.category === 'ベアリング') put(id, 50, axleH);
    else put(id, pos ?? OTHER_POS[p.category].x, OTHER_POS[p.category].h);
  }
  if (build.extraWeightG > 0) items.push({ w: build.extraWeightG, x: 50, h: 10 });

  const massG = items.reduce((a, b) => a + b.w, 0);
  if (massG <= 0) return null;
  const round1 = (v: number) => Math.round(v * 10) / 10;
  return {
    xPct: round1(items.reduce((a, b) => a + b.w * b.x, 0) / massG),
    heightMm: round1(items.reduce((a, b) => a + b.w * b.h, 0) / massG),
    massG: round1(massG),
  };
}

/** 前後位置の説明 */
export function describeCogX(xPct: number): string {
  if (xPct < 40) return 'フロント寄り';
  if (xPct > 60) return 'リヤ寄り';
  return '中央付近';
}
