/**
 * モーター音から回転数を推定する。
 * 周波数スペクトル（パワー、線形）を平均し、指定範囲で最大のピークを探して放物線補間する。
 */

export interface PeakResult {
  frequencyHz: number;
  /** ピークの強さ（周囲の中央値との比、dB） */
  prominenceDb: number;
}

/** dB 値（AnalyserNode.getFloatFrequencyData）を線形パワーに変換 */
export function dbToPower(db: number): number {
  return Number.isFinite(db) ? Math.pow(10, db / 10) : 0;
}

/** 複数フレームのスペクトル（dB）を線形パワーで平均する */
export function averageSpectra(frames: ArrayLike<number>[]): Float64Array {
  if (frames.length === 0) return new Float64Array(0);
  const n = frames[0].length;
  const sum = new Float64Array(n);
  for (const f of frames) for (let i = 0; i < n; i++) sum[i] += dbToPower(f[i]);
  for (let i = 0; i < n; i++) sum[i] /= frames.length;
  return sum;
}

export function binToHz(bin: number, sampleRate: number, fftSize: number): number {
  return (bin * sampleRate) / fftSize;
}

/**
 * パワースペクトル（bin 数 = fftSize/2）から minHz〜maxHz の最大ピークを探す。
 * 見つからない・ピークが弱すぎる場合は null。
 */
export function findPeak(
  power: ArrayLike<number>,
  sampleRate: number,
  fftSize: number,
  minHz: number,
  maxHz: number,
  minProminenceDb = 6,
): PeakResult | null {
  const lo = Math.max(1, Math.ceil((minHz * fftSize) / sampleRate));
  const hi = Math.min(power.length - 2, Math.floor((maxHz * fftSize) / sampleRate));
  if (hi <= lo) return null;
  let best = -1;
  for (let i = lo; i <= hi; i++) {
    if (power[i] > 0 && (best < 0 || power[i] > power[best])) best = i;
  }
  if (best < 0) return null;

  const window: number[] = [];
  for (let i = lo; i <= hi; i++) window.push(power[i]);
  window.sort((a, b) => a - b);
  const median = window[Math.floor(window.length / 2)];
  const prominenceDb = median > 0 ? 10 * Math.log10(power[best] / median) : Infinity;
  if (prominenceDb < minProminenceDb) return null;

  // 対数パワーで放物線補間（ビンの間の周波数を推定）
  const a = Math.log(Math.max(power[best - 1], 1e-30));
  const b = Math.log(Math.max(power[best], 1e-30));
  const c = Math.log(Math.max(power[best + 1], 1e-30));
  const denom = a - 2 * b + c;
  const offset = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
  const clamped = Math.max(-0.5, Math.min(0.5, offset));
  return { frequencyHz: binToHz(best + clamped, sampleRate, fftSize), prominenceDb };
}

/** 周波数(Hz) → 回転数(rpm)。multiplier は1回転あたりの音の周期数 */
export function rpmFromFrequency(frequencyHz: number, multiplier: number): number {
  if (!(frequencyHz > 0) || !(multiplier > 0)) return 0;
  return (frequencyHz * 60) / multiplier;
}

/** 既知の回転数から倍率を逆算（校正用） */
export function multiplierFromKnownRpm(frequencyHz: number, knownRpm: number): number | null {
  if (!(frequencyHz > 0) || !(knownRpm > 0)) return null;
  return (frequencyHz * 60) / knownRpm;
}

/** 探索する周波数範囲（回転数 3,000〜60,000rpm 相当） */
export function searchRange(multiplier: number): { minHz: number; maxHz: number } {
  return { minHz: (3000 / 60) * multiplier, maxHz: (60000 / 60) * multiplier };
}
