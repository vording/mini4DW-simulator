import { describe, expect, it } from 'vitest';
import { averageSpectra, dbToPower, findPeak, multiplierFromKnownRpm, rpmFromFrequency, searchRange } from '../rpm';

const SR = 48000;
const FFT = 8192;
const binHz = SR / FFT;

/** ガウス形のピークを持つ合成スペクトル */
function spectrum(peaks: { hz: number; amp: number }[], noise = 1e-6): Float64Array {
  const s = new Float64Array(FFT / 2).fill(noise);
  for (const { hz, amp } of peaks) {
    const center = hz / binHz;
    for (let i = 0; i < s.length; i++) s[i] += amp * Math.exp(-((i - center) ** 2) / 2);
  }
  return s;
}

describe('findPeak', () => {
  it('ビンの間にある周波数を補間して推定する', () => {
    const r = findPeak(spectrum([{ hz: 316.7, amp: 1 }]), SR, FFT, 50, 1000)!;
    expect(Math.abs(r.frequencyHz - 316.7)).toBeLessThan(binHz * 0.1);
  });
  it('範囲内の最大ピークを選ぶ', () => {
    const s = spectrum([
      { hz: 250, amp: 0.3 },
      { hz: 500, amp: 1 },
      { hz: 3000, amp: 5 }, // 範囲外
    ]);
    expect(findPeak(s, SR, FFT, 50, 1000)!.frequencyHz).toBeCloseTo(500, 0);
  });
  it('ピークがない（ノイズだけ）なら null', () => {
    expect(findPeak(spectrum([]), SR, FFT, 50, 1000)).toBeNull();
  });
  it('範囲が不正なら null', () => {
    expect(findPeak(spectrum([{ hz: 300, amp: 1 }]), SR, FFT, 1000, 50)).toBeNull();
  });
});

describe('変換', () => {
  it('周波数 → 回転数', () => {
    expect(rpmFromFrequency(300, 1)).toBe(18000);
    expect(rpmFromFrequency(1800, 6)).toBe(18000);
    expect(rpmFromFrequency(0, 1)).toBe(0);
  });
  it('既知の回転数から倍率を逆算', () => {
    expect(multiplierFromKnownRpm(600, 18000)).toBeCloseTo(2);
    expect(multiplierFromKnownRpm(600, 0)).toBeNull();
  });
  it('探索範囲は倍率に比例', () => {
    expect(searchRange(1)).toEqual({ minHz: 50, maxHz: 1000 });
    expect(searchRange(2)).toEqual({ minHz: 100, maxHz: 2000 });
  });
  it('dB の平均は線形パワーで計算', () => {
    expect(dbToPower(-10)).toBeCloseTo(0.1);
    expect(dbToPower(-Infinity)).toBe(0);
    const avg = averageSpectra([[0, -10], [-10, -10]]);
    expect(avg[0]).toBeCloseTo(0.55);
    expect(avg[1]).toBeCloseTo(0.1);
  });
});
