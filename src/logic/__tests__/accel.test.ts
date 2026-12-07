import { describe, expect, it } from 'vitest';
import { simulateStraight, theoreticalTopSpeedKmh, type AccelParams } from '../accel';

const base: AccelParams = { rpm: 19000, stallTorqueMNm: 2.4, gearRatio: 3.5, tireDiameterMm: 31, massG: 130, voltage: 3 };

describe('theoreticalTopSpeedKmh', () => {
  it('3V では元の計算式と一致', () => {
    // (20000 / 4) * 31 * π * 60 / 1e6 = 29.2168...
    expect(theoreticalTopSpeedKmh(20000, 4, 31, 3)).toBeCloseTo(29.2168, 3);
  });
  it('電圧に比例する', () => {
    expect(theoreticalTopSpeedKmh(20000, 4, 31, 2.4)! / theoreticalTopSpeedKmh(20000, 4, 31, 3)!).toBeCloseTo(0.8, 10);
  });
  it.each([
    [null, 4, 31, 3],
    [20000, 0, 31, 3],
    [20000, 4, -1, 3],
    [20000, 4, 31, null],
  ])('無効な入力は null (%s,%s,%s,%s)', (r, g, d, v) => {
    expect(theoreticalTopSpeedKmh(r, g, d, v)).toBeNull();
  });
});

describe('simulateStraight', () => {
  it('20m に到達し、速度は無負荷速度を超えない', () => {
    const r = simulateStraight(base)!;
    expect(r.timeToDistance).not.toBeNull();
    expect(r.speedAtDistance!).toBeLessThanOrEqual(r.terminalSpeed + 1e-6);
    expect(r.terminalSpeed).toBeLessThan(r.noLoadSpeed);
    // 無負荷速度は理論最高速と一致
    expect(r.noLoadSpeed * 3.6).toBeCloseTo(theoreticalTopSpeedKmh(19000, 3.5, 31, 3)!, 6);
  });
  it('速度・距離は単調増加', () => {
    const { samples } = simulateStraight(base)!;
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].x).toBeGreaterThanOrEqual(samples[i - 1].x);
      expect(samples[i].v).toBeGreaterThanOrEqual(samples[i - 1].v - 1e-9);
    }
    expect(samples.at(-1)!.x).toBeCloseTo(20, 6);
  });
  it('重いほど 20m の到達が遅い', () => {
    const light = simulateStraight({ ...base, massG: 110 })!;
    const heavy = simulateStraight({ ...base, massG: 160 })!;
    expect(heavy.timeToDistance!).toBeGreaterThan(light.timeToDistance!);
  });
  it('トルクが大きいほど速く到達する', () => {
    const weak = simulateStraight({ ...base, stallTorqueMNm: 1.5 })!;
    const strong = simulateStraight({ ...base, stallTorqueMNm: 3 })!;
    expect(strong.timeToDistance!).toBeLessThan(weak.timeToDistance!);
  });
  it('距離が短いほど同じ条件で時間も短い', () => {
    expect(simulateStraight(base, 5)!.timeToDistance!).toBeLessThan(simulateStraight(base, 20)!.timeToDistance!);
  });
  it('抵抗に負けて発進できない場合', () => {
    const r = simulateStraight({ ...base, stallTorqueMNm: 0.01, massG: 500 })!;
    expect(r.cannotStart).toBe(true);
    expect(r.timeToDistance).toBeNull();
  });
  it('無効なパラメータは null', () => {
    expect(simulateStraight({ ...base, massG: 0 })).toBeNull();
    expect(simulateStraight({ ...base, rpm: Number.NaN })).toBeNull();
  });
});
