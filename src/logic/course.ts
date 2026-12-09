import type { Course } from '../types';
import { getModel, runSegment, type AccelParams } from './accel';

/**
 * コースのひな形。「1周」は1レーン分の周回（レースでは全レーンを1周ずつ走る）。
 * - 5レーン公式大会：ジャパンカップの公式コースは全長 約212m（2025年）・232m（2014年、5周回）→ 1周 約43〜46m
 * - 3レーン ジュニアサーキット：3周で約20m（タミヤ公式）→ 1周 約6.7m。大きさは約3.1m×1.4m
 * - オーバルホームサーキット：216×120cm・2レーン。1周 約5m（外周からの推定）
 * 直線の割合・コーナー数・立体セクション（ジャンプ）の数と角度、セクションの構成は、レイアウトから見た推定値。
 * ジャンプ系のセクション（ドラゴンバック・ジャンプ台・急な坂）の数はジャンプの数とそろえている。
 */
export const COURSE_PRESETS: Course[] = [
  {
    name: '5レーン 公式大会（ジャパンカップ級）',
    lengthM: 44,
    laneCount: 5,
    straightPct: 55,
    cornerCount: 8,
    jumpCount: 3,
    jumpAngleDeg: 15,
    sections: [
      { type: 'dragonBack', count: 2 },
      { type: 'steepSlope', count: 1 },
      { type: 'laneChange', count: 1 },
      { type: 'wave', count: 1 },
    ],
  },
  {
    // 2025年の公式サーキット：全長 約212m。ウェーブ・ローリングライズ・ローリングフォールが各所にあり、
    // レーンチェンジは「レヴズチェンジャー」（タミヤの大会レポートより）。セクションの数は推定
    name: 'ジャパンカップ2025（Wakening Venom・推定）',
    lengthM: 42.4,
    laneCount: 5,
    straightPct: 50,
    cornerCount: 8,
    jumpCount: 0,
    jumpAngleDeg: 0,
    sections: [
      { type: 'laneChange', count: 1 },
      { type: 'wave', count: 3 },
      { type: 'rolling', count: 2 },
    ],
  },
  {
    name: '5レーン ショップ常設（推定）',
    lengthM: 28,
    laneCount: 5,
    straightPct: 55,
    cornerCount: 6,
    jumpCount: 2,
    jumpAngleDeg: 12,
    sections: [
      { type: 'dragonBack', count: 1 },
      { type: 'jump', count: 1 },
      { type: 'laneChange', count: 1 },
    ],
  },
  {
    name: '5レーン テクニカル（推定）',
    lengthM: 36,
    laneCount: 5,
    straightPct: 40,
    cornerCount: 10,
    jumpCount: 4,
    jumpAngleDeg: 18,
    sections: [
      { type: 'dragonBack', count: 2 },
      { type: 'jump', count: 1 },
      { type: 'steepSlope', count: 1 },
      { type: 'laneChange', count: 1 },
      { type: 'wave', count: 1 },
      { type: 'technical', count: 2 },
    ],
  },
  {
    name: '5レーン スピード（推定）',
    lengthM: 48,
    laneCount: 5,
    straightPct: 70,
    cornerCount: 6,
    jumpCount: 1,
    jumpAngleDeg: 10,
    sections: [
      { type: 'dragonBack', count: 1 },
      { type: 'bank', count: 1 },
      { type: 'longStraight', count: 2 },
    ],
  },
  {
    name: '3レーン ジュニアサーキット',
    lengthM: 6.7,
    laneCount: 3,
    straightPct: 50,
    cornerCount: 4,
    jumpCount: 0,
    jumpAngleDeg: 0,
    sections: [{ type: 'laneChange', count: 1 }],
  },
  { name: 'オーバルホームサーキット（2レーン）', lengthM: 5, laneCount: 2, straightPct: 38, cornerCount: 4, jumpCount: 0, jumpAngleDeg: 0, sections: [] },
];

export const DEFAULT_COURSE: Course = COURSE_PRESETS[0];

export function cloneCourse(c: Course): Course {
  return { ...c, sections: c.sections.map((x) => ({ ...x })) };
}

/** 以前のバージョンのひな形の名前（読み込み時に新しい既定のコースに置き換える） */
export const LEGACY_PRESET_NAMES = ['3レーン（標準・目安）', '5レーン 大会コース（目安）', 'テクニカル（コーナー多め）', 'ストレート（直線多め）'];

/** コース設定の入力範囲 */
export const COURSE_LIMITS = {
  lengthM: { min: 3, max: 2000 },
  laneCount: { min: 1, max: 8 },
  straightPct: { min: 0, max: 100 },
  cornerCount: { min: 1, max: 60 },
  jumpCount: { min: 0, max: 30 },
  jumpAngleDeg: { min: 0, max: 45 },
} as const;

export function validCourse(c: Course): boolean {
  return (Object.keys(COURSE_LIMITS) as (keyof typeof COURSE_LIMITS)[]).every((k) => {
    const v = c[k];
    return Number.isFinite(v) && v >= COURSE_LIMITS[k].min && v <= COURSE_LIMITS[k].max;
  });
}

/**
 * コーナーを抜けたあとの速度の割合。コーナー 0 → 0.94、100 → 0.99（ローラーと壁の摩擦による減速）。
 * 素組み（ノーマルモーター・4.2:1）がジュニアサーキット3周（約20m）を 5.4〜5.7秒で走るという実測例に合わせた値。
 */
export function cornerExitFactor(corner: number | null): number {
  return 0.94 + 0.05 * ((corner ?? 0) / 100);
}

/** ジャンプ着地後の速度の割合。安定性が低いほど着地で失速する */
export function landingFactor(stability: number): number {
  return 0.97 - 0.07 * (1 - stability / 100);
}

export interface LapResult {
  /** 1周のタイム（秒）。2周目（走行中の速度で周回に入った状態）の値 */
  lapTime: number;
  /** レース1回のタイム（秒）。スタート（停止）から全レーンを1周ずつ、計 laneCount 周 */
  raceTime: number;
  /** 1周目（スタートからの加速を含む）のタイム */
  firstLapTime: number;
  straightTime: number;
  cornerTime: number;
  /** 周回中の最高速度 (m/s) */
  maxSpeed: number;
  /** コーナー進入時の最高速度 (m/s) */
  cornerEntrySpeed: number;
  /** ジャンプに入るときの最高速度 (m/s)。ジャンプなしなら null */
  jumpSpeed: number | null;
  /** 平均速度 (m/s) */
  avgSpeed: number;
}

/**
 * 1周のタイムを見積もる（目安）。
 * - 直線とコーナーが交互に cornerCount 回並ぶとみなす
 * - 直線は加速シミュレーション、コーナーは進入速度から cornerExitFactor 倍に減速（区間内は平均速度で通過）
 * - ジャンプは最初の jumpCount 本の直線の終わりにあるとみなし、着地で landingFactor 倍に減速
 * - 坂の上り下り・レーンチェンジは考えない
 */
export function simulateLap(
  params: AccelParams,
  course: Course,
  effects: { corner: number | null; stability: number },
): LapResult | null {
  if (!validCourse(course)) return null;
  const model = getModel(params);
  if (!model) return null;
  const n = Math.round(course.cornerCount);
  const straightLen = (course.lengthM * course.straightPct) / 100 / n;
  const cornerLen = (course.lengthM * (100 - course.straightPct)) / 100 / n;
  const kc = cornerExitFactor(effects.corner);
  const kj = landingFactor(effects.stability);

  let v = 0;
  let result: LapResult | null = null;
  const lanes = Math.round(course.laneCount);
  const laps = Math.max(2, lanes);
  let raceTime = 0;
  let firstLapTime = 0;
  let lap2: Omit<LapResult, 'raceTime' | 'firstLapTime'> | null = null;
  // 1周目はスタートからの加速。1周のタイムは2周目（周回中）の値、レースタイムはレーン数ぶんの合計
  for (let lap = 0; lap < laps; lap++) {
    let straightTime = 0;
    let cornerTime = 0;
    let maxSpeed = v;
    let cornerEntrySpeed = 0;
    let jumpSpeed: number | null = null;
    for (let i = 0; i < n; i++) {
      const seg = runSegment(model, v, straightLen);
      if (!seg) return null;
      straightTime += seg.time;
      maxSpeed = Math.max(maxSpeed, seg.vMax);
      v = seg.vEnd;
      if (i < course.jumpCount) {
        jumpSpeed = Math.max(jumpSpeed ?? 0, v);
        v *= kj;
      }
      cornerEntrySpeed = Math.max(cornerEntrySpeed, v);
      const vOut = v * kc;
      if (cornerLen > 0) {
        if ((v + vOut) / 2 <= 0) return null;
        cornerTime += cornerLen / ((v + vOut) / 2);
      }
      v = vOut;
    }
    const lapTime = straightTime + cornerTime;
    if (lap === 0) firstLapTime = lapTime;
    if (lap < lanes) raceTime += lapTime;
    if (lap === 1) lap2 = { lapTime, straightTime, cornerTime, maxSpeed, cornerEntrySpeed, jumpSpeed, avgSpeed: course.lengthM / lapTime };
  }
  result = lap2 ? { ...lap2, raceTime, firstLapTime } : null;
  return result;
}

// ---------- 危険度 ----------
export type RiskLevel = '低' | '中' | '高';

export interface Risk {
  /** 0〜100 */
  score: number;
  level: RiskLevel;
  /** 危険度を上げている主な理由 */
  reasons: string[];
}

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));
const levelOf = (score: number): RiskLevel => (score < 35 ? '低' : score < 65 ? '中' : '高');

/** 重心の高さの基準 (mm)。これより高いと飛びやすく、跳ねやすい */
export const COG_HEIGHT_REF = 15;

/**
 * ジャンプでの飛びすぎの危険度（目安）。
 * 放物線の飛距離 v²·sin2θ/g を、実際のジャンプに近づくよう 1/4 に縮めて基準にし、
 * 安定性（マスダンパー・ブレーキなど）、重心の高さ、軽さで補正する。
 */
export function jumpRisk(
  speed: number | null,
  course: Course,
  stability: number,
  cogHeightMm: number | null,
  weightG: number,
): Risk | null {
  if (speed === null || course.jumpCount === 0) return null;
  const theta = (course.jumpAngleDeg * Math.PI) / 180;
  const flight = (0.25 * speed * speed * Math.sin(2 * theta)) / 9.81; // m
  const fromSpeed = ((flight - 0.2) / 1.0) * 100;
  const fromStability = -(stability - 40) * 0.8;
  const fromCog = cogHeightMm === null ? 0 : (cogHeightMm - COG_HEIGHT_REF) * 2;
  const fromWeight = Math.max(0, 140 - weightG) * 0.2;
  const score = clamp100(fromSpeed + fromStability + fromCog + fromWeight);
  const reasons: string[] = [];
  if (fromSpeed > 50) reasons.push(`ジャンプ進入が速い（${(speed * 3.6).toFixed(1)}km/h・飛距離 約${flight.toFixed(1)}m）`);
  if (fromStability > 0) reasons.push('安定性が低い（マスダンパー・ブレーキで改善）');
  if (fromCog > 4) reasons.push(`重心が高い（${cogHeightMm!.toFixed(1)}mm）`);
  if (fromWeight > 4) reasons.push('軽くて浮きやすい');
  return { score, level: levelOf(score), reasons };
}

/**
 * コーナーでのコースアウトの危険度（目安）。
 * コーナー進入速度が高いほど危険。コーナー（ローラー）と安定性で下がる。
 */
export function courseOutRisk(cornerEntrySpeed: number | null, corner: number | null, stability: number): Risk | null {
  if (cornerEntrySpeed === null || corner === null) return null;
  const kmh = cornerEntrySpeed * 3.6;
  const fromSpeed = (kmh - 12) * 3.5;
  const fromCorner = -(corner - 50) * 0.8;
  const fromStability = -(stability - 40) * 0.3;
  const score = clamp100(fromSpeed + fromCorner + fromStability);
  const reasons: string[] = [];
  if (fromSpeed > 50) reasons.push(`コーナー進入が速い（${kmh.toFixed(1)}km/h）`);
  if (fromCorner > 0) reasons.push('ローラーの摩擦が大きい・径が小さい');
  if (fromStability > 3) reasons.push('安定性が低い');
  return { score, level: levelOf(score), reasons };
}
