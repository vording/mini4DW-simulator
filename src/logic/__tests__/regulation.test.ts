import { describe, expect, it } from 'vitest';
import { checkMachine, checkNumeric, formatLimit, summarize, validateRegulationSet } from '../regulation';
import { defaultRegulationSet, emptyMachineSpec } from '../../storage/defaults';
import type { MachineSpec } from '../../types';

const set = defaultRegulationSet();

function spec(overrides: Partial<MachineSpec['values']> = {}, motor = 'トルクチューン2', battery = 'アルカリ電池'): MachineSpec {
  return {
    values: { lengthMm: '160', widthMm: '100', heightMm: '50', groundClearanceMm: '2', weightG: '120', rollerCount: '6', ...overrides },
    motor,
    battery,
  };
}

describe('checkNumeric', () => {
  it('上限ちょうどは OK', () => {
    expect(checkNumeric('widthMm', '105', { min: null, max: 105 }).status).toBe('ok');
  });
  it('上限超過は NG と超過量', () => {
    const r = checkNumeric('widthMm', '107.5', { min: null, max: 105 });
    expect(r.status).toBe('ng');
    expect(r.excess).toBe(2.5);
    expect(r.reason).toBe('上限 105mm を 2.5mm 超えています');
  });
  it('下限不足は NG と不足量（負の値）', () => {
    const r = checkNumeric('weightG', '88.2', { min: 90, max: null });
    expect(r.status).toBe('ng');
    expect(r.excess).toBe(-1.8);
    expect(r.reason).toBe('下限 90g に 1.8g 足りません');
  });
  it('浮動小数の誤差を丸める', () => {
    expect(checkNumeric('lengthMm', '165.3', { min: null, max: 165 }).excess).toBe(0.3);
  });
  it('下限ちょうどは OK', () => {
    expect(checkNumeric('groundClearanceMm', '1', { min: 1, max: null }).status).toBe('ok');
  });
  it('制限なしは常に OK', () => {
    expect(checkNumeric('heightMm', '999', { min: null, max: null }).status).toBe('ok');
  });
  it('未入力は unset', () => {
    expect(checkNumeric('heightMm', '', { min: null, max: 70 }).status).toBe('unset');
  });
  it('負の数・小数のローラー数は invalid', () => {
    expect(checkNumeric('heightMm', '-3', { min: null, max: 70 }).status).toBe('invalid');
    expect(checkNumeric('rollerCount', '4.5', { min: null, max: 6 }).status).toBe('invalid');
  });
});

describe('checkMachine', () => {
  it('すべて規定内なら全 OK', () => {
    const results = checkMachine(spec(), set);
    expect(results).toHaveLength(8);
    expect(summarize(results)).toEqual({ ok: 8, ng: 0, pending: 0, allOk: true });
  });
  it('NG 項目を検出する', () => {
    const results = checkMachine(spec({ rollerCount: '8' }, '謎モーター'), set);
    const s = summarize(results);
    expect(s.ng).toBe(2);
    expect(s.allOk).toBe(false);
    expect(results.find((r) => r.key === 'motor')!.reason).toContain('謎モーター');
    expect(results.find((r) => r.key === 'rollerCount')!.excess).toBe(2);
  });
  it('未入力があると allOk にならない', () => {
    const s = summarize(checkMachine(emptyMachineSpec(), set));
    expect(s).toEqual({ ok: 0, ng: 0, pending: 8, allOk: false });
  });
});

describe('formatLimit', () => {
  it('表示形式', () => {
    expect(formatLimit({ min: 1, max: 5 }, 'mm')).toBe('1〜5mm');
    expect(formatLimit({ min: 90, max: null }, 'g')).toBe('90g以上');
    expect(formatLimit({ min: null, max: 105 }, 'mm')).toBe('105mm以下');
    expect(formatLimit({ min: null, max: null }, 'mm')).toBe('制限なし');
  });
});

describe('validateRegulationSet', () => {
  it('初期値は妥当', () => {
    expect(validateRegulationSet(set)).toEqual([]);
  });
  it('下限 > 上限、空の名前を検出', () => {
    const bad = { ...set, name: ' ', limits: { ...set.limits, widthMm: { min: 110, max: 105 } } };
    expect(validateRegulationSet(bad)).toEqual(['セット名を入力してください', '全幅：下限が上限より大きくなっています']);
  });
});
