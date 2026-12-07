import type { SpeedResult } from '../types';

function isPositive(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

/**
 * 理論最高速度を計算する。
 * 速度(km/h) = (rpm ÷ ギア比) × タイヤ直径(mm) × π × 60 ÷ 1,000,000
 * いずれかが未入力・0以下・非有限なら null。
 */
export function calcSpeed(
  rpm: number | null,
  gearRatio: number | null,
  tireDiameterMm: number | null,
): SpeedResult | null {
  if (!isPositive(rpm) || !isPositive(gearRatio) || !isPositive(tireDiameterMm)) return null;
  const kmh = ((rpm / gearRatio) * tireDiameterMm * Math.PI * 60) / 1_000_000;
  return { kmh, ms: kmh / 3.6 };
}

/** 比較用：基準に対する差（%）。基準が無効なら null */
export function diffPercent(value: number, base: number): number | null {
  if (!Number.isFinite(base) || base === 0) return null;
  return ((value - base) / base) * 100;
}
