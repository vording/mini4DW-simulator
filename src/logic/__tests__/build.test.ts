import { describe, expect, it } from 'vitest';
import { computeBuildStats, massDamperFactor, toMachineSpec } from '../build';
import { equippedIds, removePartFromSlots, slotsForCategory } from '../parts';
import { checkMachine, summarize } from '../regulation';
import { createDefaultData, emptyBuild } from '../../storage/defaults';
import { theoreticalTopSpeedKmh } from '../accel';

const data = createDefaultData();
const base = data.builds.find((b) => b.id === data.baseBuildId)!;
const tuned = data.builds.find((b) => b.id === data.editingBuildId)!;
const byName = (n: string) => data.parts.find((p) => p.name === n)!;
const roller19 = byName('19mmアルミベアリングローラー');
const hd3 = byName('ハイパーダッシュ3モーター');

describe('computeBuildStats', () => {
  it('重量はローラーを左右2個ずつ数えて合計する', () => {
    const s = computeBuildStats(base, data.parts);
    // AR35 + TT2 17 + ギア3 + タイヤ14 + アルカリ46 + ステー3+3 + 13mmプラ×4(1.0) + ボディ14 + 追加5
    expect(s.weightG).toBeCloseTo(35 + 17 + 3 + 14 + 46 + 6 + 4 + 14 + 5, 5);
    expect(s.warnings).toEqual([]);
    expect(s.rollerCount).toBe(4);
  });
  it('全幅はステー取付幅＋最大ローラー径', () => {
    expect(computeBuildStats(base, data.parts).dims.widthMm).toEqual({ value: 85 + 13, source: 'auto' });
    expect(computeBuildStats(tuned, data.parts).dims.widthMm.value).toBe(86 + 19);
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
    expect(s.warnings).toEqual([]);
  });
  it('使うパーツの一覧と費用（単価未入力は数だけ）', () => {
    const parts = data.parts.map((p) => (p.id === roller19.id ? { ...p, unitPrice: 300 } : p.id === hd3.id ? { ...p, unitPrice: null } : p));
    const s = computeBuildStats(tuned, parts);
    expect(s.partList.find((x) => x.part.id === roller19.id)!.qty).toBe(6); // 前1段+後2段 = 3組 = 6個
    const expected = s.partList.reduce((a, x) => a + (x.part.unitPrice ?? 0) * x.qty, 0);
    expect(s.cost).toBe(expected);
    expect(s.unpriced).toBe(s.partList.filter((x) => x.part.unitPrice === null).length);
    expect(s.unpriced).toBeGreaterThanOrEqual(1);
  });
  it('空の構成は警告を出し、速度は null', () => {
    const s = computeBuildStats(emptyBuild('空'), data.parts);
    expect(s.topSpeedKmh).toBeNull();
    expect(s.accel).toBeNull();
    expect(s.warnings).toContain('モーターが未装着です');
    expect(s.dims.widthMm.source).toBe('unknown');
  });
  it('スペック未入力のパーツは警告', () => {
    const parts = data.parts.map((p) => (p.id === tuned.slots.motor ? { ...p, spec: { kind: 'motor' as const, rpm: null, stallTorqueMNm: 2, shafts: 1 } } : p));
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
    const wide = { ...byName('FRPワイドステー'), id: 'wide', spec: { kind: 'stay' as const, mountWidthMm: 88 } };
    const b = { ...tuned, slots: { ...tuned.slots, frontStays: [wide.id] } };
    const results = checkMachine(toMachineSpec(computeBuildStats(b, [...data.parts, wide])), data.regulationSets[0]);
    const w = results.find((r) => r.key === 'widthMm')!;
    expect(w.status).toBe('ng');
    expect(w.excess).toBe(2);
  });
});

describe('parts helpers', () => {
  it('slotsForCategory', () => {
    expect(slotsForCategory('ローラー')).toEqual(['frontRollerUpper', 'frontRollerMiddle', 'frontRollerLower', 'rearRollerUpper', 'rearRollerMiddle', 'rearRollerLower']);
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
  it('ローラーは段ごとに別のものを付けられる（同じ段は置き換え）', async () => {
    const { equipPart, rollerIds } = await import('../parts');
    const big = byName('19mmアルミベアリングローラー').id;
    const small = byName('13mmベアリングローラー').id;
    let s = equipPart(base.slots, 'frontRollerLower', big);
    s = equipPart(s, 'frontRollerUpper', small);
    expect(rollerIds(s, 'front')).toEqual([big, small]); // 下段から
    s = equipPart(s, 'frontRollerUpper', big);
    expect(rollerIds(s, 'front')).toEqual([big, big]);
    const st = computeBuildStats({ ...base, slots: equipPart(equipPart(base.slots, 'frontRollerLower', big), 'frontRollerUpper', small) }, data.parts);
    expect(st.rollerCount).toBe(6);
  });
  it('旧形式のローラー配列は下段・上段に振り分ける', async () => {
    const { rollersFromList } = await import('../parts');
    expect(rollersFromList('rear', ['a'])).toEqual({ rearRollerUpper: null, rearRollerMiddle: null, rearRollerLower: 'a' });
    expect(rollersFromList('rear', ['a', 'b'])).toEqual({ rearRollerUpper: 'b', rearRollerMiddle: null, rearRollerLower: 'a' });
    expect(rollersFromList('rear', ['a', 'b', 'c'])).toEqual({ rearRollerUpper: 'c', rearRollerMiddle: 'b', rearRollerLower: 'a' });
  });
  it('ステーは前後それぞれ重ねて付けられる（同じものは重ねない・最大3枚）', async () => {
    const { equipPart, MAX_STAY_STACK } = await import('../parts');
    const frp = byName('FRPワイドステー').id;
    let s = equipPart(base.slots, 'frontStays', frp);
    expect(s.frontStays).toEqual([byName('標準フロントステー').id, frp]);
    expect(equipPart(s, 'frontStays', frp)).toBe(s);
    for (let i = 0; i < 5; i++) s = equipPart(s, 'frontStays', `x${i}`);
    expect(s.frontStays).toHaveLength(MAX_STAY_STACK);
  });
  it('重ねたステーはいちばん広いステーで全幅を計算し、重量は全部足す', () => {
    const frp = byName('FRPワイドステー');
    const one = computeBuildStats({ ...base, slots: { ...base.slots, frontStays: [frp.id] } }, data.parts);
    const two = computeBuildStats({ ...base, slots: { ...base.slots, frontStays: [byName('標準フロントステー').id, frp.id] } }, data.parts);
    expect(two.dims.widthMm.value).toBe(one.dims.widthMm.value);
    expect(two.weightG!).toBeCloseTo(one.weightG! + (byName('標準フロントステー').weightG ?? 0), 6);
  });
  it('unequip は指定位置を外す', async () => {
    const { unequip, equippedCount } = await import('../parts');
    const s = unequip(tuned.slots, 'rearRollerUpper');
    expect(s.rearRollerUpper).toBeNull();
    expect(s.rearRollerLower).toBe(roller19.id);
    expect(unequip(tuned.slots, 'motor').motor).toBeNull();
    expect(equippedCount(tuned.slots, roller19.id)).toBe(6);
  });
});

describe('パーツの効果', () => {
  const stats = (slots: Partial<typeof base.slots>, parts = data.parts) => computeBuildStats({ ...base, slots: { ...base.slots, ...slots } }, parts);
  const add = (...names: string[]) => ({ others: [...base.slots.others, ...names.map((n) => byName(n).id)] });
  const ref = stats({});

  it('ベアリングで駆動効率が上がり、20m到達が速くなる', () => {
    const s = stats(add('丸穴ボールベアリング（4個）'));
    expect(s.factors.efficiency).toBeCloseTo(ref.factors.efficiency + 0.04, 6);
    expect(s.accel!.timeToDistance!).toBeLessThan(ref.accel!.timeToDistance!);
  });
  it('シャーシで駆動効率と安定性が変わる', () => {
    const ma = stats({ chassis: byName('MAシャーシ').id });
    expect(ma.factors.efficiency).toBeGreaterThan(ref.factors.efficiency);
    expect(ma.stability).toBeGreaterThan(ref.stability);
  });
  it('ブレーキは安定性を上げ、コーナーを下げる', () => {
    const s = stats(add('ブレーキスポンジ（3mm）'));
    expect(s.stability).toBe(ref.stability + 10);
    expect(s.corner!).toBeLessThan(ref.corner!);
  });
  it('マスダンパーは安定性を上げるが重くなる', () => {
    const s = stats(add('マスダンパー（ヘビー・10g）'));
    expect(s.stability).toBeGreaterThan(ref.stability + 10); // 後ろ端（105%）に付くので 10pt より効く
    expect(s.weightG).toBeCloseTo(ref.weightG + 10, 6);
  });
  it('マスダンパーは前後の端ほどよく効き、中央は効きが弱い', () => {
    expect(massDamperFactor(50)).toBeCloseTo(0.8);
    expect(massDamperFactor(0)).toBeCloseTo(1.2);
    expect(massDamperFactor(115)).toBeCloseTo(1.3);
    expect(massDamperFactor(null)).toBe(1);
    const side = stats(add('サイドマスダンパー'));
    expect(side.stability - ref.stability).toBeCloseTo(8 * 0.8, 6);
  });
  it('ベアリングローラーはプラローラーよりコーナーが良い', () => {
    const r = byName('13mmベアリングローラー').id;
    expect(stats({ frontRollerLower: r, rearRollerLower: r }).corner!).toBeGreaterThan(ref.corner!);
  });
  it('ローラーがなければコーナーは null', () => {
    expect(stats({ frontRollerLower: null, rearRollerLower: null }).corner).toBeNull();
  });
  it('ローフリクションタイヤは転がり抵抗が小さく、グリップも小さい', () => {
    const s = stats({ tire: byName('ローハイトタイヤ（ローフリクション）').id });
    expect(s.factors.rollingResistance).toBeLessThan(ref.factors.rollingResistance);
    expect(s.factors.grip!).toBeLessThan(ref.factors.grip!);
  });
  it('ウイング付きボディは空気抵抗が増える', () => {
    const s = stats({ others: [byName('ウイング付きボディ').id] });
    expect(s.factors.dragArea).toBeGreaterThan(ref.factors.dragArea);
    expect(s.stability).toBeGreaterThan(ref.stability);
  });
  it('グリップの低いタイヤ＋高トルクで発進時に空転する', () => {
    const s = stats({ motor: byName('パワーダッシュモーター').id, gear: byName('パワーギヤ（5:1）').id, tire: byName('大径ローフリクションタイヤ').id });
    expect(s.accel!.slipAtStart).toBe(true);
  });
  it('安定性・コーナーは 0〜100 に収まる', () => {
    const many = Array(20).fill(byName('ボールリンクマスダンパー').id);
    expect(stats({ others: many }).stability).toBe(100);
  });
});
