import { describe, expect, it } from 'vitest';
import { checkMachine, checkNumeric, formatLimit, summarize, validateRegulationSet } from '../regulation';
import { createDefaultData, defaultRegulationSet } from '../../storage/defaults';
import { findTemplate, REGULATION_TEMPLATES } from '../regulationPresets';
import type { MachineSpec } from '../../types';

const set = defaultRegulationSet(['トルクチューン2']);

function spec(overrides: Partial<MachineSpec['values']> = {}, motor = 'トルクチューン2', battery = 'アルカリ電池（2本）'): MachineSpec {
  return {
    values: { lengthMm: 160, widthMm: 100, heightMm: 50, groundClearanceMm: 2, weightG: 120, rollerCount: 6, tireDiameterMm: 26, tireWidthMm: 8.5, ...overrides },
    motor,
    battery,
    fitIssues: [],
  };
}

describe('checkNumeric', () => {
  it('上限ちょうどは OK', () => expect(checkNumeric('widthMm', 105, { min: null, max: 105 }).status).toBe('ok'));
  it('上限超過は NG と超過量', () => {
    const r = checkNumeric('widthMm', 107.5, { min: null, max: 105 });
    expect(r).toMatchObject({ status: 'ng', excess: 2.5, reason: '上限 105mm を 2.5mm 超えています' });
  });
  it('下限不足は NG と不足量（負の値）', () => {
    const r = checkNumeric('weightG', 88.2, { min: 90, max: null });
    expect(r).toMatchObject({ status: 'ng', excess: -1.8, reason: '下限 90g に 1.8g 足りません' });
  });
  it('浮動小数の誤差を丸める', () => expect(checkNumeric('lengthMm', 165.3, { min: null, max: 165 }).excess).toBe(0.3));
  it('下限ちょうどは OK', () => expect(checkNumeric('groundClearanceMm', 1, { min: 1, max: null }).status).toBe('ok'));
  it('制限なしは常に OK', () => expect(checkNumeric('heightMm', 999, { min: null, max: null }).status).toBe('ok'));
  it('不明な値は unset', () => expect(checkNumeric('heightMm', null, { min: null, max: 70 }).status).toBe('unset'));
});

describe('checkMachine', () => {
  it('すべて規定内なら全 OK', () => {
    expect(summarize(checkMachine(spec(), set))).toEqual({ ok: 11, ng: 0, pending: 0, allOk: true });
  });
  it('NG 項目を検出する（タイヤ径・モーター）', () => {
    const results = checkMachine(spec({ tireDiameterMm: 36, rollerCount: 12 }, '謎モーター'), set);
    expect(summarize(results).ng).toBe(2);
    expect(results.find((r) => r.key === 'motor')!.reason).toContain('謎モーター');
    expect(results.find((r) => r.key === 'tireDiameterMm')!.excess).toBe(1);
    expect(results.find((r) => r.key === 'rollerCount')!.status).toBe('ok'); // 公式規則はローラー数の制限なし
  });
  it('シャーシに付かないパーツは「取り付け」が NG', () => {
    const r = checkMachine({ ...spec(), fitIssues: ['付きません'] }, set).find((x) => x.key === 'fit')!;
    expect(r).toMatchObject({ status: 'ng', reason: '付きません' });
  });
  it('未装着・不明があると allOk にならない', () => {
    const s = summarize(checkMachine(spec({ lengthMm: null }, ''), set));
    expect(s).toEqual({ ok: 9, ng: 0, pending: 2, allOk: false });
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
  it('初期値は妥当', () => expect(validateRegulationSet(set)).toEqual([]));
  it('下限 > 上限、空の名前を検出', () => {
    const bad = { ...set, name: ' ', limits: { ...set.limits, widthMm: { min: 110, max: 105 } } };
    expect(validateRegulationSet(bad)).toEqual(['セット名を入力してください', '全幅：下限が上限より大きくなっています']);
  });
});

describe('レギュレーションのテンプレート', () => {
  const parts = createDefaultData().parts;
  const motorOf = (n: string) => parts.find((p) => p.name === n)!.name;
  it('どのテンプレートも検証を通り、名前が重ならない', () => {
    const names = REGULATION_TEMPLATES.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of REGULATION_TEMPLATES) expect(validateRegulationSet(t.create(parts))).toEqual([]);
  });
  it('モーター限定クラス', () => {
    const tune = findTemplate('チューン系モーター限定')!.create(parts).allowedMotors;
    expect(tune).toContain(motorOf('トルクチューン2 PROモーター'));
    expect(tune).not.toContain(motorOf('ハイパーダッシュ3モーター'));
    expect(findTemplate('ノーマルモーター限定')!.create(parts).allowedMotors).toEqual(['ノーマルモーター', 'ノーマルモーター（両軸）']);
  });
  it('制限なしは寸法の規定がない', () => {
    const set = findTemplate('制限なし')!.create(parts);
    expect(Object.values(set.limits).every((l) => l.min === null && l.max === null)).toBe(true);
  });
});
