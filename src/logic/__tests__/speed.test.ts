import { describe, expect, it } from 'vitest';
import { calcSpeed, diffPercent } from '../speed';

describe('calcSpeed', () => {
  it('計算式どおりの km/h を返す', () => {
    // (20000 / 4) * 31 * π * 60 / 1e6 = 29.2168...
    const r = calcSpeed(20000, 4, 31)!;
    expect(r.kmh).toBeCloseTo(29.2168, 3);
    expect(r.ms).toBeCloseTo(r.kmh / 3.6, 10);
  });

  it('ギア比が小さいほど速い', () => {
    expect(calcSpeed(15000, 3.5, 26)!.kmh).toBeGreaterThan(calcSpeed(15000, 4.2, 26)!.kmh);
  });

  it('タイヤ径に比例する', () => {
    expect(calcSpeed(15000, 3.7, 31)!.kmh / calcSpeed(15000, 3.7, 24)!.kmh).toBeCloseTo(31 / 24, 10);
  });

  it.each([
    [null, 4, 31],
    [20000, null, 31],
    [20000, 4, null],
    [0, 4, 31],
    [20000, 0, 31],
    [20000, 4, -1],
    [Number.NaN, 4, 31],
    [Number.POSITIVE_INFINITY, 4, 31],
  ])('無効な入力 (%s, %s, %s) は null', (rpm, g, d) => {
    expect(calcSpeed(rpm, g, d)).toBeNull();
  });
});

describe('diffPercent', () => {
  it('基準との差を%で返す', () => {
    expect(diffPercent(110, 100)).toBeCloseTo(10);
    expect(diffPercent(90, 100)).toBeCloseTo(-10);
  });
  it('基準が0なら null', () => {
    expect(diffPercent(10, 0)).toBeNull();
  });
});
