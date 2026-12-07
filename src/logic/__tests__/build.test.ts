import { describe, expect, it } from 'vitest';
import { computeBuildStats, toMachineSpec } from '../build';
import { equippedIds, removePartFromSlots, slotsForCategory } from '../parts';
import { checkMachine, summarize } from '../regulation';
import { createDefaultData, emptyBuild, SAMPLE_ITEMS } from '../../storage/defaults';
import { theoreticalTopSpeedKmh } from '../accel';

const data = createDefaultData();
const base = data.builds.find((b) => b.id === data.baseBuildId)!;
const tuned = data.builds.find((b) => b.id === data.editingBuildId)!;
const byName = (n: string) => data.parts.find((p) => p.name === n)!;
const byItem = (n: string) => data.parts.find((p) => p.itemNo === n)!;
const roller19 = byItem(SAMPLE_ITEMS.roller19);
const hd3 = byItem(SAMPLE_ITEMS.hyperDash3);

describe('computeBuildStats', () => {
  it('重量はローラーを左右2個ずつ数えて合計する', () => {
    const s = computeBuildStats(base, data.parts);
    // シャーシ40 + TT2 17 + ギア3 + タイヤ14 + アルカリ46 + ステー4+4 + 13mm×4(1.5) + ボディ12 + 追加5
    expect(s.weightG).toBeCloseTo(40 + 17 + 3 + 14 + 46 + 8 + 6 + 12 + 5, 5);
    expect(s.warnings).toEqual([]);
    expect(s.rollerCount).toBe(4);
  });
  it('全幅はステー取付幅＋最大ローラー径', () => {
    expect(computeBuildStats(base, data.parts).dims.widthMm).toEqual({ value: 85 + 13, source: 'auto' });
    expect(computeBuildStats(tuned, data.parts).dims.widthMm.value).toBe(85 + 19);
  });
  it('実測値で上書きできる', () => {
    const b = { ...base, overrides: { ...base.overrides, widthMm: 104.5, lengthMm: 160 } };
    const s = computeBuildStats(b, data.parts);
    expect(s.dims.widthMm).toEqual({ value: 104.5, source: 'override' });
    expect(s.dims.lengthMm).toEqual({ value: 160, source: 'override' });
    expect(s.dims.heightMm.source).toBe('auto');
  });
  it('最高速は理論式と一致し、加速シミュレーションも計算される', () => {
    const s = computeBuildStats(tuned, data.parts);
    const rpm = hd3.spec.kind === 'motor' ? hd3.spec.rpm! : 0;
    expect(s.topSpeedKmh).toBeCloseTo(theoreticalTopSpeedKmh(rpm, 3.5, 26, 2.8)!, 6);
    expect(s.accel?.timeToDistance).toBeGreaterThan(0);
    // カタログ品（ギヤ・ローラー・マスダンパー・ブレーキ）は重量未入力
    expect(s.warnings).toHaveLength(1);
    expect(s.warnings[0]).toContain('重量が未入力のパーツが4種類あります');
  });
  it('仮データは未所持なので、全パーツが不足として数えられる', () => {
    const s = computeBuildStats(tuned, data.parts);
    const roller = s.missing.find((m) => m.part.id === roller19.id)!;
    expect(roller.needed).toBe(6); // 前1段+後2段 = 3組 = 6個
    expect(roller.shortage).toBe(6);
  });
  it('所持数があれば不足分だけ数える・費用を計算する', () => {
    // 未所持パーツは単価付き（カタログ価格）。ローラー以外を全部所持にして費用を確かめる
    const parts = data.parts.map((p) =>
      p.id === roller19.id ? { ...p, ownedQty: 4, unitPrice: 300 } : { ...p, ownedQty: 10 },
    );
    const s = computeBuildStats(tuned, parts);
    expect(s.missing.find((m) => m.part.id === roller19.id)!.shortage).toBe(2);
    expect(s.missing.some((m) => m.part.id === hd3.id)).toBe(false);
    expect(s.missing).toHaveLength(1);
    expect(s.missingCost).toBe(600);
  });
  it('空の構成は警告を出し、速度は null', () => {
    const s = computeBuildStats(emptyBuild('空'), data.parts);
    expect(s.topSpeedKmh).toBeNull();
    expect(s.accel).toBeNull();
    expect(s.warnings).toContain('モーターが未装着です');
    expect(s.dims.widthMm.source).toBe('unknown');
  });
  it('スペック未入力のパーツは警告', () => {
    const parts = data.parts.map((p) => (p.id === tuned.slots.motor ? { ...p, spec: { kind: 'motor' as const, rpm: null, stallTorqueMNm: 2 } } : p));
    const s = computeBuildStats(tuned, parts);
    expect(s.topSpeedKmh).toBeNull();
    expect(s.warnings[0]).toContain('回転数が未入力');
  });
});

describe('レギュレーション連携', () => {
  it('サンプル構成は初期レギュレーションで全OK', () => {
    const set = data.regulationSets[0];
    expect(summarize(checkMachine(toMachineSpec(computeBuildStats(base, data.parts)), set)).allOk).toBe(true);
  });
  it('ワイドステー＋19mmで全幅NG', () => {
    const wide = { ...byName('キット標準フロントステー（取付幅85mm・目安）'), id: 'wide', spec: { kind: 'stay' as const, mountWidthMm: 88 } };
    const b = { ...tuned, slots: { ...tuned.slots, frontStay: wide.id } };
    const results = checkMachine(toMachineSpec(computeBuildStats(b, [...data.parts, wide])), data.regulationSets[0]);
    const w = results.find((r) => r.key === 'widthMm')!;
    expect(w.status).toBe('ng');
    expect(w.excess).toBe(2);
  });
});

describe('parts helpers', () => {
  it('slotsForCategory', () => {
    expect(slotsForCategory('ローラー')).toEqual(['frontRollers', 'rearRollers']);
    expect(slotsForCategory('モーター')).toEqual(['motor']);
    expect(slotsForCategory('マスダンパー')).toEqual(['others']);
  });
  it('removePartFromSlots は全スロットから外す', () => {
    const id = roller19.id;
    const s = removePartFromSlots(tuned.slots, id);
    expect(equippedIds(s)).not.toContain(id);
    expect(s.motor).toBe(tuned.slots.motor);
  });
});

describe('equipPart / unequip', () => {
  it('単体スロットは置き換え', async () => {
    const { equipPart } = await import('../parts');
    const s = equipPart(base.slots, 'motor', 'x');
    expect(s.motor).toBe('x');
    expect(base.slots.motor).not.toBe('x'); // 元は変更しない
  });
  it('ローラーは最大3段まで追加', async () => {
    const { equipPart, MAX_ROLLER_TIERS } = await import('../parts');
    let s = base.slots;
    for (let i = 0; i < 5; i++) s = equipPart(s, 'frontRollers', 'r');
    expect(s.frontRollers).toHaveLength(MAX_ROLLER_TIERS);
  });
  it('unequip は指定位置を外す', async () => {
    const { unequip, equippedCount } = await import('../parts');
    const s = unequip(tuned.slots, 'rearRollers', 0);
    expect(s.rearRollers).toHaveLength(1);
    expect(unequip(tuned.slots, 'motor').motor).toBeNull();
    expect(equippedCount(tuned.slots, roller19.id)).toBe(6);
  });
});
