import { describe, expect, it } from 'vitest';
import { TAMIYA_CATALOG } from '../../storage/tamiyaCatalog';
import { createDefaultData, kitParts, LEGACY_BUILTIN_MOTOR_NAMES, SAMPLE_ITEMS, tamiyaProductUrl } from '../../storage/defaults';
import { migrateV2, validateAppData } from '../backup';
import { SPEC_KIND_BY_CATEGORY, equippedIds } from '../parts';
import { computeBuildStats } from '../build';
import type { AppData, Part } from '../../types';

describe('タミヤ製品カタログ', () => {
  it('品番が重複しない', () => {
    const items = TAMIYA_CATALOG.map((c) => c.itemNo);
    expect(new Set(items).size).toBe(items.length);
    expect(items.length).toBeGreaterThan(600);
  });
  it('カテゴリとスペックの種類が一致し、価格は正の整数', () => {
    for (const c of TAMIYA_CATALOG) {
      expect(c.spec.kind, c.name).toBe(SPEC_KIND_BY_CATEGORY[c.category]);
      expect(Number.isInteger(c.price) && c.price > 0, c.name).toBe(true);
    }
  });
  it('モーターは全て回転数とトルクがある', () => {
    const motors = TAMIYA_CATALOG.filter((c) => c.category === 'モーター');
    expect(motors.length).toBeGreaterThan(40);
    for (const m of motors) expect(m.spec, m.name).toMatchObject({ rpm: expect.any(Number), stallTorqueMNm: expect.any(Number) });
  });
  it('サンプル構成で使う品番がカタログにある', () => {
    for (const item of Object.values(SAMPLE_ITEMS)) expect(TAMIYA_CATALOG.some((c) => c.itemNo === item), item).toBe(true);
  });
  it('製品ページのURL', () => {
    expect(tamiyaProductUrl('15477')).toBe('https://www.tamiya.com/japan/products/15477/index.html');
  });
});

describe('初期データ', () => {
  const d = createDefaultData();
  it('キット目安データとカタログ品が入る', () => {
    expect(d.parts.length).toBe(kitParts().length + TAMIYA_CATALOG.length);
    expect(d.parts.every((p) => p.ownedQty === 0 && p.builtin)).toBe(true);
  });
  it('サンプル構成は全スロットが埋まり、速度と加速を計算できる', () => {
    for (const b of d.builds) {
      const s = b.slots;
      expect([s.chassis, s.motor, s.gear, s.tire, s.battery, s.frontStay, s.rearStay].every((x) => x !== null), b.name).toBe(true);
      const stats = computeBuildStats(b, d.parts);
      expect(stats.topSpeedKmh, b.name).not.toBeNull();
      expect(stats.accel, b.name).not.toBeNull();
      expect(stats.dims.widthMm.value, b.name).not.toBeNull();
    }
  });
  it('サンプルの最高速は現実的な範囲（15〜45km/h）', () => {
    for (const b of d.builds) {
      const v = computeBuildStats(b, d.parts).topSpeedKmh!;
      expect(v).toBeGreaterThan(15);
      expect(v).toBeLessThan(45);
    }
  });
  it('レギュレーションの使用可能モーターにカタログのモーターが入る（重複なし）', () => {
    const motors = d.regulationSets[0].allowedMotors;
    expect(motors).toContain('ハイパーダッシュ3モーター');
    expect(new Set(motors).size).toBe(motors.length);
  });
});

/** v2 時代の仮データ */
function legacyPart(id: string, name: string, category: Part['category'], spec: Part['spec'], ownedQty = 0): Record<string, unknown> {
  return { id, name, category, material: '', ownedQty, unitPrice: null, weightG: 18, spec, memo: '仮データ', builtin: true, updatedAt: '2026-01-01T00:00:00.000Z' };
}

function v2Data(): Record<string, unknown> {
  const fresh = createDefaultData();
  return {
    ...JSON.parse(JSON.stringify(fresh)),
    schemaVersion: 2,
    parts: [
      legacyPart('old-tt2', 'トルクチューン2', 'モーター', { kind: 'motor', rpm: 14000, stallTorqueMNm: 6 }),
      legacyPart('old-hd3', 'ハイパーダッシュ3', 'モーター', { kind: 'motor', rpm: 19000, stallTorqueMNm: 6 }, 1),
      legacyPart('old-gear', 'ギア 3.5:1', 'ギア', { kind: 'gear', ratio: 3.5 }),
      legacyPart('old-unused', '19mmローラー', 'ローラー', { kind: 'roller', diameterMm: 19 }),
      { ...legacyPart('mine', '自作ステー', 'ステー', { kind: 'stay', mountWidthMm: 90 }), builtin: false },
    ],
    builds: [
      {
        id: 'b1', name: '旧構成', extraWeightG: 0, memo: '',
        overrides: { lengthMm: null, widthMm: null, heightMm: null, groundClearanceMm: null },
        slots: { chassis: null, motor: null, gear: 'old-gear', tire: null, battery: null, frontStay: 'mine', rearStay: null, frontRollers: [], rearRollers: [], others: [] },
      },
    ],
    editingBuildId: 'b1',
    baseBuildId: null,
    rpmMeasurements: [],
    regulationSets: [{ ...fresh.regulationSets[0], allowedMotors: ['トルクチューン2', 'ハイパーダッシュ3'] }],
    activeRegulationSetId: fresh.regulationSets[0].id,
  };
}

describe('v2 → v3 の移行', () => {
  const r = validateAppData(v2Data());
  const d = (r as { data: AppData }).data;
  it('変換に成功し、元のバージョンを返す', () => {
    expect(r.ok && r.migratedFrom).toBe(2);
    expect(d.schemaVersion).toBe(3);
  });
  it('持っている・使っている旧仮データと自作パーツは残す', () => {
    const ids = d.parts.map((p) => p.id);
    expect(ids).toContain('old-hd3'); // 所持
    expect(ids).toContain('old-gear'); // 構成で使用
    expect(ids).toContain('mine'); // 自作
  });
  it('持っていない・使っていない旧仮データは消す', () => {
    const ids = d.parts.map((p) => p.id);
    expect(ids).not.toContain('old-tt2');
    expect(ids).not.toContain('old-unused');
  });
  it('カタログ品とキット目安データを追加し、構成の参照は保たれる', () => {
    expect(d.parts.filter((p) => p.itemNo).length).toBe(TAMIYA_CATALOG.length);
    expect(d.parts.some((p) => p.name === 'キット標準シャーシ（目安）')).toBe(true);
    const ids = new Set(d.parts.map((p) => p.id));
    expect(equippedIds(d.builds[0].slots).every((id) => ids.has(id))).toBe(true);
  });
  it('使用可能モーターにカタログのモーターを追加する', () => {
    const m = d.regulationSets[0].allowedMotors;
    expect(m).toContain('トルクチューン2');
    expect(m).toContain('トルクチューン2モーター');
    expect(LEGACY_BUILTIN_MOTOR_NAMES).toContain('トルクチューン2');
  });
  it('2回目の移行でカタログが重複しない', () => {
    const again = migrateV2({ ...JSON.parse(JSON.stringify(d)), schemaVersion: 2 });
    expect(again.parts.length).toBe(d.parts.length);
  });
  it('変換後のデータは v3 として再検証できる', () => {
    const re = validateAppData(JSON.parse(JSON.stringify(d)));
    expect(re.ok && !re.migratedFrom).toBe(true);
  });
});
