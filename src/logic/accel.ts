/**
 * 直線加速シミュレーション（目安）。
 *
 * モデル：
 * - ブラシ付きDCモーターの直線特性 T(ω) = Ts × (1 − ω/ω0)
 * - 回転数・トルクは電圧に比例（基準電圧 3.0V）
 * - 駆動力 F = η × T × ギア比 ÷ タイヤ半径
 * - 抵抗 = 転がり抵抗 Crr × m × g ＋ 空気抵抗 ½ρ CdA v²
 * - 4輪駆動なので、駆動力はタイヤのグリップ μ × m × g を超えない（超える分は空転）
 * - 回転部分の慣性・電池の電圧降下は考えない
 */
export const NOMINAL_VOLTAGE = 3.0;

export interface AccelParams {
  rpm: number;
  stallTorqueMNm: number;
  gearRatio: number;
  tireDiameterMm: number;
  massG: number;
  voltage: number;
  /** 駆動系の効率 */
  efficiency?: number;
  /** 転がり抵抗係数 */
  rollingResistance?: number;
  /** 空気抵抗 Cd×A (m²) */
  dragArea?: number;
  /** タイヤのグリップ（摩擦係数）。省略時は空転を考えない */
  grip?: number;
}

export interface AccelSample {
  t: number;
  x: number;
  v: number;
}

export interface AccelResult {
  samples: AccelSample[];
  /** 距離 distanceM に到達した時間。到達しなければ null */
  timeToDistance: number | null;
  /** 到達時点の速度(m/s) */
  speedAtDistance: number | null;
  /** 抵抗込みの到達可能速度(m/s) */
  terminalSpeed: number;
  /** 抵抗なしの理論最高速(m/s) */
  noLoadSpeed: number;
  /** 発進時に駆動力が抵抗を上回らない */
  cannotStart: boolean;
  /** 発進時にグリップが足りず空転している（駆動力がグリップで頭打ち） */
  slipAtStart: boolean;
}

const G = 9.81;
const AIR_DENSITY = 1.2;

export const DEFAULT_ACCEL = {
  efficiency: 0.7,
  rollingResistance: 0.03,
  dragArea: 0.0008,
};

function isPos(n: number) {
  return Number.isFinite(n) && n > 0;
}

export function validAccelParams(p: AccelParams): boolean {
  return [p.rpm, p.stallTorqueMNm, p.gearRatio, p.tireDiameterMm, p.massG, p.voltage].every(isPos);
}

export interface Model {
  m: number;
  noLoadSpeed: number;
  terminalSpeed: number;
  cannotStart: boolean;
  slipAtStart: boolean;
  /** 加速度 (m/s²) */
  accel: (v: number) => number;
  /** 静止から加速したときの 時間・距離・速度 の表（必要になったときに作る） */
  curve?: Curve;
}

interface Curve {
  t: Float64Array;
  x: Float64Array;
  v: Float64Array;
  n: number;
}

const CURVE_DT = 0.004;
const CURVE_MAX_T = 60;

/** 静止からの加速カーブを1回だけ計算して表にする。v は単調に増える */
function curveOf(model: Model): Curve {
  if (model.curve) return model.curve;
  const cap = Math.ceil(CURVE_MAX_T / CURVE_DT) + 2;
  const t = new Float64Array(cap);
  const x = new Float64Array(cap);
  const v = new Float64Array(cap);
  let n = 1;
  // 終端速度のごく近くまで来たら打ち切る（以降は等速とみなす）
  const vStop = model.terminalSpeed * 0.99995;
  while (n < cap && v[n - 1] < vStop) {
    const vNext = step(model, v[n - 1], CURVE_DT);
    if (vNext <= v[n - 1]) break;
    t[n] = t[n - 1] + CURVE_DT;
    x[n] = x[n - 1] + ((v[n - 1] + vNext) / 2) * CURVE_DT;
    v[n] = vNext;
    n++;
  }
  model.curve = { t, x, v, n };
  return model.curve;
}

/** 単調増加の配列 arr[0..n) で value を挟む位置 i（arr[i] <= value < arr[i+1]）と割合 */
function locate(arr: Float64Array, n: number, value: number): [number, number] {
  let lo = 0;
  let hi = n - 1;
  if (value <= arr[0]) return [0, 0];
  if (value >= arr[hi]) return [hi, 0];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= value) lo = mid;
    else hi = mid;
  }
  const span = arr[lo + 1] - arr[lo];
  return [lo, span > 0 ? (value - arr[lo]) / span : 0];
}

const lerp = (arr: Float64Array, i: number, f: number) => (f === 0 ? arr[i] : arr[i] + (arr[i + 1] - arr[i]) * f);

/** 加速カーブ上で、距離 xq の時点の時間と速度。表の先は終端速度の等速とみなす */
function atDistance(c: Curve, xq: number): { t: number; v: number } {
  const last = c.n - 1;
  if (xq >= c.x[last]) {
    const vEnd = c.v[last];
    return { t: c.t[last] + (vEnd > 0 ? (xq - c.x[last]) / vEnd : Infinity), v: vEnd };
  }
  const [i, f] = locate(c.x, c.n, xq);
  return { t: lerp(c.t, i, f), v: lerp(c.v, i, f) };
}

// 同じパラメータのモデルは使い回す（ランキング・ギヤ比比較などで何度も呼ばれるため）
const modelCache = new Map<string, Model | null>();
const MODEL_CACHE_MAX = 300;
const paramsKey = (p: AccelParams) =>
  `${p.rpm}|${p.stallTorqueMNm}|${p.gearRatio}|${p.tireDiameterMm}|${p.massG}|${p.voltage}|${p.efficiency}|${p.rollingResistance}|${p.dragArea}|${p.grip}`;

/** 運動モデルを組み立てる（パラメータが不正なら null） */
export function getModel(p: AccelParams): Model | null {
  const key = paramsKey(p);
  const hit = modelCache.get(key);
  if (hit !== undefined) return hit;
  const m = buildModel(p);
  if (modelCache.size >= MODEL_CACHE_MAX) modelCache.delete(modelCache.keys().next().value!);
  modelCache.set(key, m);
  return m;
}

/**
 * 1ステップ進める（ホイン法＝2次のルンゲ・クッタ）。
 * 刻みを粗くしても精度が落ちにくいので、細かい刻みのオイラー法より計算がずっと少ない
 */
function step(model: Model, v: number, dt: number): number {
  const a1 = model.accel(v);
  const vPred = Math.max(0, v + a1 * dt);
  return Math.max(0, v + ((a1 + model.accel(vPred)) / 2) * dt);
}

function buildModel(p: AccelParams): Model | null {
  if (!validAccelParams(p)) return null;
  const eta = p.efficiency ?? DEFAULT_ACCEL.efficiency;
  const crr = p.rollingResistance ?? DEFAULT_ACCEL.rollingResistance;
  const cda = p.dragArea ?? DEFAULT_ACCEL.dragArea;

  const scale = p.voltage / NOMINAL_VOLTAGE;
  const omega0 = ((p.rpm * 2 * Math.PI) / 60) * scale; // モーター無負荷角速度 (rad/s)
  const ts = (p.stallTorqueMNm / 1000) * scale; // N·m
  const r = p.tireDiameterMm / 2000; // m
  const m = p.massG / 1000; // kg
  const noLoadSpeed = (omega0 / p.gearRatio) * r;
  const gripLimit = p.grip !== undefined && p.grip > 0 ? p.grip * m * G : Infinity;
  const slipAtStart = (eta * ts * p.gearRatio) / r > gripLimit;

  const driveForce = (v: number) => {
    const omegaMotor = (v / r) * p.gearRatio;
    const torque = Math.max(0, ts * (1 - omegaMotor / omega0));
    return Math.min((eta * torque * p.gearRatio) / r, gripLimit);
  };
  const resist = (v: number) => crr * m * G + 0.5 * AIR_DENSITY * cda * v * v;

  // 終端速度：駆動力 = 抵抗 となる速度を二分法で求める
  let terminalSpeed = 0;
  const cannotStart = driveForce(0) <= resist(0);
  if (!cannotStart) {
    let lo = 0;
    let hi = noLoadSpeed;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (driveForce(mid) > resist(mid)) lo = mid;
      else hi = mid;
    }
    terminalSpeed = lo;
  }
  return { m, noLoadSpeed, terminalSpeed, cannotStart, slipAtStart, accel: (v) => (driveForce(v) - resist(v)) / m };
}

export function simulateStraight(
  p: AccelParams,
  distanceM = 20,
  { maxTime = 15, sampleEvery = 0.02 } = {},
): AccelResult | null {
  const model = getModel(p);
  if (!model) return null;
  const { noLoadSpeed, terminalSpeed, cannotStart, slipAtStart } = model;

  const samples: AccelSample[] = [{ t: 0, x: 0, v: 0 }];
  let timeToDistance: number | null = null;
  let speedAtDistance: number | null = null;

  if (!cannotStart) {
    const c = curveOf(model);
    const hit = atDistance(c, distanceM);
    if (hit.t <= maxTime) {
      timeToDistance = hit.t;
      speedAtDistance = hit.v;
    }
    const tEnd = timeToDistance ?? maxTime;
    for (let ts = sampleEvery; ts < tEnd; ts += sampleEvery) {
      const [i, f] = locate(c.t, c.n, ts);
      if (ts >= c.t[c.n - 1]) {
        const vEnd = c.v[c.n - 1];
        samples.push({ t: ts, x: c.x[c.n - 1] + vEnd * (ts - c.t[c.n - 1]), v: vEnd });
      } else samples.push({ t: ts, x: lerp(c.x, i, f), v: lerp(c.v, i, f) });
    }
    if (timeToDistance !== null) samples.push({ t: timeToDistance, x: distanceM, v: speedAtDistance! });
  }

  return { samples, timeToDistance, speedAtDistance, terminalSpeed, noLoadSpeed, cannotStart, slipAtStart };
}

/**
 * 速度 v0 (m/s) で入った区間 distanceM を走る。区間の所要時間と出口速度を返す。
 * 駆動力より抵抗が大きければ減速する（止まってしまう場合は null）
 */
export function runSegment(
  p: AccelParams | Model,
  v0: number,
  distanceM: number,
  { dt = 0.008, maxTime = 60 } = {},
): { time: number; vEnd: number; vMax: number } | null {
  const model = 'accel' in p && typeof p.accel === 'function' ? (p as Model) : getModel(p as AccelParams);
  if (!model || distanceM <= 0) return distanceM <= 0 ? { time: 0, vEnd: v0, vMax: v0 } : null;
  // 加速中（終端速度より遅い）なら、加速カーブの表から求める
  if (!model.cannotStart && v0 >= 0 && v0 < model.terminalSpeed) {
    const c = curveOf(model);
    if (v0 <= c.v[c.n - 1]) {
      const [i, f] = locate(c.v, c.n, v0);
      const t0 = lerp(c.t, i, f);
      const x0 = lerp(c.x, i, f);
      const end = atDistance(c, x0 + distanceM);
      const time = end.t - t0;
      if (time <= maxTime) return { time, vEnd: end.v, vMax: Math.max(v0, end.v) };
      return null;
    }
  }
  let t = 0;
  let x = 0;
  let v = v0;
  let vMax = v0;
  while (t < maxTime) {
    const vNext = step(model, v, dt);
    if (vNext === 0 && v === 0) return null;
    const xNext = x + ((v + vNext) / 2) * dt;
    if (xNext >= distanceM) {
      const frac = (distanceM - x) / (xNext - x);
      const vEnd = v + (vNext - v) * frac;
      return { time: t + frac * dt, vEnd, vMax: Math.max(vMax, vEnd) };
    }
    t += dt;
    x = xNext;
    v = vNext;
    vMax = Math.max(vMax, v);
  }
  return null;
}

/** 理論最高速度(km/h)。速度 = (rpm ÷ ギア比) × タイヤ直径 × π × 60 ÷ 1,000,000（電圧補正つき） */
export function theoreticalTopSpeedKmh(
  rpm: number | null,
  gearRatio: number | null,
  tireDiameterMm: number | null,
  voltage: number | null = NOMINAL_VOLTAGE,
): number | null {
  if (rpm === null || gearRatio === null || tireDiameterMm === null || voltage === null) return null;
  if (![rpm, gearRatio, tireDiameterMm, voltage].every(isPos)) return null;
  const effRpm = rpm * (voltage / NOMINAL_VOLTAGE);
  return ((effRpm / gearRatio) * tireDiameterMm * Math.PI * 60) / 1_000_000;
}
