import { describe, expect, it } from 'vitest';
import { exportData, exportFileName, importData, validateAppData } from '../backup';
import { createDefaultData } from '../../storage/defaults';
import type { AppData } from '../../types';

function sample(): AppData {
  const d = createDefaultData();
  d.parts[0].ownedQty = 2;
  d.rpmMeasurements.push({
    id: 'm1', partId: d.parts[3].id, label: 'TT2', frequencyHz: 233.3, multiplier: 1, rpm: 14000,
    measuredAt: '2026-12-07T00:00:00.000Z', memo: '',
  });
  return d;
}

describe('export / import', () => {
  it('往復で同じデータに戻る', () => {
    const d = sample();
    expect(importData(exportData(d))).toEqual({ ok: true, data: d });
  });
  it('壊れた JSON を拒否', () => {
    expect(importData('{oops')).toEqual({ ok: false, error: 'JSONとして読み込めませんでした' });
  });
  it('他のアプリのファイルを拒否', () => {
    expect(importData(JSON.stringify({ foo: 1 }))).toEqual({ ok: false, error: 'このアプリのバックアップファイルではありません' });
  });
  it('不正な所持数を拒否', () => {
    const d = sample() as unknown as { parts: Record<string, unknown>[] };
    d.parts[0].ownedQty = -1;
    expect(importData(exportData(d as unknown as AppData))).toEqual({ ok: false, error: 'パーツ[1] の所持数が不正です' });
  });
  it('カテゴリとスペックの種類が合わなければ拒否', () => {
    const d = sample() as unknown as { parts: Record<string, unknown>[] };
    d.parts[0].spec = { kind: 'motor', rpm: 1, stallTorqueMNm: 1 };
    expect(importData(exportData(d as unknown as AppData)).ok).toBe(false);
  });
  it('構成から存在しないパーツを外す', () => {
    const d = sample();
    d.builds[0].slots.motor = 'nope';
    d.builds[0].slots.others.push('nope');
    const r = validateAppData(d);
    expect(r.ok && r.data.builds[0].slots.motor).toBeNull();
    expect(r.ok && r.data.builds[0].slots.others).not.toContain('nope');
  });
  it('存在しない選択中IDは補正', () => {
    const d = { ...sample(), editingBuildId: 'x', baseBuildId: 'y', activeRegulationSetId: 'z' };
    const r = validateAppData(d);
    expect(r.ok && r.data.editingBuildId).toBe(d.builds[0].id);
    expect(r.ok && r.data.baseBuildId).toBeNull();
    expect(r.ok && r.data.activeRegulationSetId).toBe(d.regulationSets[0].id);
  });
  it('未知のバージョンを拒否', () => {
    expect(validateAppData({ ...sample(), schemaVersion: 99 }).ok).toBe(false);
  });
  it('ファイル名', () => {
    expect(exportFileName(new Date(2026, 11, 7, 9, 5))).toBe('mini4wd-backup-20261207-0905.json');
  });
});

describe('旧形式（v1）からの変換', () => {
  const v1 = {
    schemaVersion: 1,
    motors: [
      { id: 'm1', name: 'トルクチューン2', rpm: 14500 },
      { id: 'm2', name: '自作モーター', rpm: 17000 },
    ],
    gearRatios: [{ id: 'g', ratio: 3.5 }],
    speedConditions: [],
    regulationSets: [
      {
        id: 'r1', name: 'ショップ',
        limits: {
          lengthMm: { min: null, max: 165 }, widthMm: { min: null, max: 110 }, heightMm: { min: null, max: 70 },
          groundClearanceMm: { min: 1, max: null }, weightG: { min: 90, max: null }, rollerCount: { min: null, max: 6 },
        },
        allowedMotors: ['トルクチューン2'], allowedBatteries: ['アルカリ電池'],
      },
    ],
    activeRegulationSetId: 'r1',
    machineSpec: {},
    parts: [
      { id: 'p1', name: 'ローラー', category: 'ローラー', material: 'アルミ', quantity: 4, unitPrice: 800, memo: '', status: 'owned', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'p2', name: 'ステー', category: 'ステー', material: '', quantity: 2, unitPrice: null, memo: '', status: 'toBuy', updatedAt: '2026-01-01T00:00:00.000Z' },
    ],
  };
  const r = validateAppData(v1);
  it('変換に成功する', () => {
    expect(r.ok).toBe(true);
    expect(r.ok && r.migratedFrom).toBe(1);
  });
  const d = (r as { data: AppData }).data;
  it('所持は所持数、買うは 0', () => {
    expect(d.parts.find((p) => p.id === 'p1')!.ownedQty).toBe(4);
    expect(d.parts.find((p) => p.id === 'p2')!.ownedQty).toBe(0);
    expect(d.parts.find((p) => p.id === 'p1')!.spec.kind).toBe('roller');
  });
  it('モータープリセットを統合', () => {
    const tt2 = d.parts.filter((p) => p.name === 'トルクチューン2');
    expect(tt2).toHaveLength(1);
    expect(tt2[0].spec).toMatchObject({ rpm: 14500 });
    expect(d.parts.find((p) => p.name === '自作モーター')!.spec).toMatchObject({ rpm: 17000 });
  });
  it('レギュレーションを引き継ぐ', () => {
    expect(d.regulationSets.map((s) => s.name)).toEqual(['ショップ']);
    expect(d.activeRegulationSetId).toBe('r1');
  });
  it('変換後のデータは最新形式として再検証できる', () => {
    expect(validateAppData(JSON.parse(JSON.stringify(d))).ok).toBe(true);
  });
});
