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

interface Model {
  m: number;
  noLoadSpeed: number;
  terminalSpeed: number;
  cannotStart: boolean;
  slipAtStart: boolean;
  /** 加速度 (m/s²) */
  accel: (v: number) => number;
}

/** 運動モデルを組み立てる（パラメータが不正なら null） */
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
  { dt = 0.0005, maxTime = 15, sampleEvery = 0.02 } = {},
): AccelResult | null {
  const model = buildModel(p);
  if (!model) return null;
  const { noLoadSpeed, terminalSpeed, cannotStart, slipAtStart } = model;

  const samples: AccelSample[] = [{ t: 0, x: 0, v: 0 }];
  let t = 0;
  let x = 0;
  let v = 0;
  let nextSample = sampleEvery;
  let timeToDistance: number | null = null;
  let speedAtDistance: number | null = null;

  if (!cannotStart) {
    while (t < maxTime) {
      const vNext = Math.max(0, v + model.accel(v) * dt);
      const xNext = x + ((v + vNext) / 2) * dt;
      if (xNext >= distanceM) {
        // 区間内で線形補間
        const frac = (distanceM - x) / (xNext - x);
        timeToDistance = t + frac * dt;
        speedAtDistance = v + (vNext - v) * frac;
        samples.push({ t: timeToDistance, x: distanceM, v: speedAtDistance });
        break;
      }
      t += dt;
      x = xNext;
      v = vNext;
      if (t >= nextSample) {
        samples.push({ t, x, v });
        nextSample += sampleEvery;
      }
    }
  }

  return { samples, timeToDistance, speedAtDistance, terminalSpeed, noLoadSpeed, cannotStart, slipAtStart };
}

/**
 * 速度 v0 (m/s) で入った区間 distanceM を走る。区間の所要時間と出口速度を返す。
 * 駆動力より抵抗が大きければ減速する（止まってしまう場合は null）
 */
export function runSegment(
  p: AccelParams,
  v0: number,
  distanceM: number,
  { dt = 0.002, maxTime = 60 } = {},
): { time: number; vEnd: number; vMax: number } | null {
  const model = buildModel(p);
  if (!model || distanceM <= 0) return distanceM <= 0 ? { time: 0, vEnd: v0, vMax: v0 } : null;
  let t = 0;
  let x = 0;
  let v = v0;
  let vMax = v0;
  while (t < maxTime) {
    const vNext = Math.max(0, v + model.accel(v) * dt);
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
