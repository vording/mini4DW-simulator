import { describe, expect, it } from 'vitest';
import { exportData, exportFileName, importData, validateAppData } from '../backup';
import { createDefaultData } from '../../storage/defaults';
import type { AppData } from '../../types';

function sample(): AppData {
  const d = createDefaultData();
  d.parts[0].memo = '予備あり';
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
  it('不正な単価を拒否', () => {
    const d = sample() as unknown as { parts: Record<string, unknown>[] };
    d.parts[0].unitPrice = 'abc';
    expect(importData(exportData(d as unknown as AppData))).toEqual({ ok: false, error: 'パーツ[1] の単価が不正です' });
  });
  it('汎用パーツ一式以外のパーツは削除し、足りない汎用パーツは補う', () => {
    const d = sample();
    const extra = { ...d.parts[0], id: 'mine', name: '自作パーツ', builtin: false };
    d.parts = [...d.parts.slice(1), extra];
    d.builds[0].slots.others.push('mine');
    const r = validateAppData(JSON.parse(JSON.stringify(d)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.parts.some((p) => p.id === 'mine')).toBe(false);
    expect(r.data.parts).toHaveLength(createDefaultData().parts.length);
    expect(r.data.builds[0].slots.others).not.toContain('mine');
  });
  it('新しく増えたスペック項目は初期値で補い、新しい汎用パーツ（MEシャーシ）も入る', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.parts = d.parts.filter((p: { name: string }) => p.name !== 'MEシャーシ');
    const ar = d.parts.find((p: { name: string }) => p.name === 'ARシャーシ');
    delete ar.spec.wheelbaseMm;
    delete ar.spec.batteryHeightMm;
    const r = validateAppData(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.parts.find((p) => p.name === 'ARシャーシ')!.spec).toMatchObject({ wheelbaseMm: 82, batteryHeightMm: 15 });
    expect(r.data.parts.some((p) => p.name === 'MEシャーシ')).toBe(true);
  });
  it('旧レギュレーションはタイヤの規定を補い、初期セットのローラー数の上限（6個）を外す', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.regulationSets[0].name = '公式大会用（仮）';
    d.regulationSets[0].limits.rollerCount = { min: null, max: 6 };
    delete d.regulationSets[0].limits.tireDiameterMm;
    delete d.regulationSets[0].limits.tireWidthMm;
    const r = validateAppData(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.regulationSets[0].limits.tireDiameterMm).toEqual({ min: 22, max: 35 });
    expect(r.data.regulationSets[0].limits.rollerCount).toEqual({ min: null, max: null });
    expect(r.data.regulationSets[0].name).toBe('公認競技会規則');
  });
  it('旧データのモーター・ギヤには片軸を補う', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    for (const p of d.parts) if (p.spec.kind === 'motor' || p.spec.kind === 'gear') delete p.spec.shafts;
    const r = validateAppData(d);
    expect(r.ok && r.data.parts.find((p) => p.name === 'ハイパーダッシュ3モーター')!.spec).toMatchObject({ shafts: 1 });
    expect(r.ok && r.data.parts.find((p) => p.name === 'マッハダッシュPROモーター')!.spec).toMatchObject({ shafts: 2 });
  });
  it('以前のコースのひな形は新しい既定のコースに置き換える', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.course = { name: '3レーン（標準・目安）', lengthM: 120, straightPct: 60, cornerCount: 8, jumpCount: 1, jumpAngleDeg: 12 };
    const r = validateAppData(d);
    expect(r.ok && r.data.course.name).toBe('5レーン 公式大会（ジャパンカップ級）');
  });
  it('レーン数のないコースは長さから補う', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.course = { name: '自作', lengthM: 7, straightPct: 50, cornerCount: 4, jumpCount: 0, jumpAngleDeg: 0 };
    const r = validateAppData(d);
    expect(r.ok && r.data.course.laneCount).toBe(3);
  });
  it('使用可能な電池が旧バージョンの名前なら今の電池の名前に置き換える（車検で NG にならない）', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.regulationSets[0].allowedBatteries = ['アルカリ電池', 'ニッケル水素電池'];
    const r = validateAppData(d);
    expect(r.ok && r.data.regulationSets[0].allowedBatteries).toEqual(['アルカリ電池（2本）', 'ニッケル水素電池（2本）']);
  });
  it('新しく増えた汎用モーターは使用可能リストに足し、外したモーターは戻さない', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.parts = d.parts.filter((p: { name: string }) => p.name !== 'マッハダッシュPROモーター');
    d.regulationSets[0].allowedMotors = d.regulationSets[0].allowedMotors.filter((m: string) => m !== 'マッハダッシュPROモーター' && m !== 'ノーマルモーター');
    const r = validateAppData(d);
    expect(r.ok && r.data.regulationSets[0].allowedMotors).toContain('マッハダッシュPROモーター');
    expect(r.ok && r.data.regulationSets[0].allowedMotors).not.toContain('ノーマルモーター');
  });
  it('単価が未入力の汎用パーツは初期値の単価で補う', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    for (const p of d.parts) p.unitPrice = null;
    const r = validateAppData(d);
    expect(r.ok && r.data.parts.every((p) => p.unitPrice !== null)).toBe(true);
    expect(r.ok && r.data.parts.find((p) => p.name === 'ハイパーダッシュ3モーター')!.unitPrice).toBe(506);
  });
  it('すべての汎用パーツに単価が入っている', () => {
    expect(createDefaultData().parts.filter((p) => p.unitPrice === null).map((p) => p.name)).toEqual([]);
  });
  it('汎用パーツの編集内容は残る', () => {
    const d = sample();
    d.parts[1].unitPrice = 1234;
    const r = validateAppData(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.data.parts.find((p) => p.id === d.parts[1].id)!.unitPrice).toBe(1234);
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
  it('旧形式のステー（前後1枚ずつ）は重ね付けできる形に変換する', () => {
    const d = sample();
    const slots = d.builds[0].slots as unknown as Record<string, unknown>;
    const [front, rear] = [d.builds[0].slots.frontStays[0], d.builds[0].slots.rearStays[0]];
    delete slots.frontStays;
    delete slots.rearStays;
    slots.frontStay = front;
    slots.rearStay = null;
    const r = validateAppData(d);
    expect(r.ok && r.data.builds[0].slots.frontStays).toEqual([front]);
    expect(r.ok && r.data.builds[0].slots.rearStays).toEqual([]);
    expect(rear).toBeTruthy();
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
  it('パーツは汎用パーツ一式になる', () => {
    expect(d.parts.map((p) => p.name)).toEqual(createDefaultData().parts.map((p) => p.name));
    expect(d.parts.some((p) => p.name === '自作モーター')).toBe(false);
  });
  it('レギュレーションを引き継ぐ', () => {
    expect(d.regulationSets.map((s) => s.name)).toEqual(['ショップ']);
    expect(d.activeRegulationSetId).toBe('r1');
  });
  it('変換後のデータは最新形式として再検証できる', () => {
    expect(validateAppData(JSON.parse(JSON.stringify(d))).ok).toBe(true);
  });
});

describe('v3（カタログ）→ v5 の移行', () => {
  const fresh = createDefaultData();
  const legacy = (id: string, name: string, category: string, spec: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    id, name, category, material: '', ownedQty: 0, unitPrice: 506, weightG: 17, spec, memo: '', itemNo: '15477', builtin: true,
    updatedAt: '2026-01-01T00:00:00.000Z', ...extra,
  });
  const v3 = {
    ...JSON.parse(JSON.stringify(fresh)),
    schemaVersion: 3,
    parts: [
      legacy('hd3', 'ハイパーダッシュ3モーター J-CUP 2020', 'モーター', { kind: 'motor', rpm: 25600, stallTorqueMNm: 6.6 }, { ownedQty: 1 }),
      legacy('ma', 'MAシャーシ', 'シャーシ', { kind: 'chassis', lengthMm: 150, heightMm: 45, groundClearanceMm: 2 }, { ownedQty: 1 }),
      legacy('bearing', '丸穴ボールベアリング4個セット', 'ベアリング', { kind: 'none' }, { ownedQty: 2 }),
    ],
    builds: [{ ...fresh.builds[0], slots: { ...fresh.builds[0].slots, motor: 'hd3', chassis: 'ma', others: ['bearing'] } }],
    editingBuildId: fresh.builds[0].id,
    baseBuildId: null,
    regulationSets: [{ ...fresh.regulationSets[0], allowedMotors: ['ハイパーダッシュ3モーター J-CUP 2020'] }],
  };
  const r = validateAppData(v3);
  const d = (r as { data: AppData }).data;
  it('変換に成功し、元のバージョンを返す', () => {
    expect(r.ok && r.migratedFrom).toBe(3);
    expect(d.schemaVersion).toBe(5);
  });
  it('パーツは汎用パーツ一式だけになる', () => {
    expect(d.parts.map((p) => p.name)).toEqual(fresh.parts.map((p) => p.name));
    expect(d.parts.some((p) => p.id === 'hd3' || p.id === 'bearing')).toBe(false);
  });
  it('構成のパーツは同じ名前の汎用パーツに付け替え、見つからないものは外す', () => {
    const ma = d.parts.find((p) => p.name === 'MAシャーシ')!;
    expect(d.builds[0].slots.chassis).toBe(ma.id);
    expect(d.builds[0].slots.motor).toBeNull();
    expect(d.builds[0].slots.others).toEqual([]);
  });
  it('使用可能モーターに汎用モーター名を追加', () => {
    expect(d.regulationSets[0].allowedMotors).toContain('トルクチューン2モーター');
  });
  it('変換後のデータは最新形式として再検証できる', () => {
    expect(validateAppData(JSON.parse(JSON.stringify(d))).ok).toBe(true);
  });
});

describe('v4 → v5 の移行', () => {
  it('所持数は消え、パーツと構成はそのまま', () => {
    const fresh = createDefaultData();
    const v4 = JSON.parse(JSON.stringify(fresh));
    v4.schemaVersion = 4;
    for (const p of v4.parts) p.ownedQty = 3;
    const r = validateAppData(v4);
    expect(r.ok && r.migratedFrom).toBe(4);
    if (!r.ok) return;
    expect(r.data.parts.every((p) => !('ownedQty' in p))).toBe(true);
    expect(r.data.builds).toEqual(fresh.builds);
  });
});
