import { describe, expect, it } from 'vitest';
import { adviseForCourse, applyAdvice } from '../courseAdvice';
import { COURSE_PRESETS, cloneCourse } from '../course';
import { changeSection, courseDemands, withSections } from '../sections';
import { BUILTIN_KNOWLEDGE } from '../../data/knowledge';
import { createDefaultData } from '../../storage/defaults';
import type { Course } from '../../types';

const data = createDefaultData();
const [base, tuned] = data.builds;
const reg = data.regulationSets[0];
const byName = (n: string) => data.parts.find((p) => p.name === n)!;
const preset = (name: string) => cloneCourse(COURSE_PRESETS.find((c) => c.name.startsWith(name))!);
const advise = (b = tuned, c: Course = preset('5レーン 公式大会')) => adviseForCourse(b, data.parts, c, reg, BUILTIN_KNOWLEDGE);

describe('コースの求めること', () => {
  it('ジャンプ系が多いと減速・着地が高い', () => {
    const d = courseDemands(preset('5レーン テクニカル'));
    expect(d.brake).toBe(3);
    expect(d.landing).toBe(3);
  });
  it('セクションなしのオーバルは減速・着地を求めない', () => {
    const d = courseDemands(preset('オーバル'));
    expect(d.brake).toBe(0);
    expect(d.landing).toBe(0);
  });
  it('セクションを足すとジャンプの数がそろう', () => {
    let c = preset('オーバル');
    c = withSections(c, changeSection(c.sections, 'dragonBack', 2));
    expect(c.jumpCount).toBe(2);
    expect(c.jumpAngleDeg).toBeGreaterThan(0);
    c = withSections(c, changeSection(c.sections, 'dragonBack', -2));
    expect(c.jumpCount).toBe(0);
  });
});

describe('コース対策の提案', () => {
  it('ジャンプの多いコースでブレーキのない構成にはブレーキを提案し、根拠の知識を付ける', () => {
    const noBrake = { ...tuned, slots: { ...tuned.slots, others: tuned.slots.others.filter((id) => data.parts.find((p) => p.id === id)!.category !== 'ブレーキ') } };
    const r = advise(noBrake, preset('5レーン テクニカル'));
    const brake = r.items.find((a) => a.id === 'brake-add');
    expect(brake).toBeTruthy();
    expect(brake!.effect!.dStability).toBeGreaterThan(0);
    expect(brake!.knowledge.some((k) => k.id === 'k-brake-slope')).toBe(true);
    expect(brake!.knowledge.every((k) => k.sources.length > 0)).toBe(true);
  });
  it('マスダンパーのない構成には着地対策を提案', () => {
    const r = advise(base, preset('5レーン テクニカル'));
    expect(r.items.some((a) => a.id === 'damper-add')).toBe(true);
  });
  it('レーンチェンジのあるコースでリヤ上段が空いていれば上段ローラーを提案', () => {
    const r = advise(base, preset('ジャパンカップ2025'));
    const a = r.items.find((x) => x.id === 'roller-rear-upper');
    expect(a).toBeTruthy();
    expect(a!.change!.apply(base.slots).rearRollerUpper).toBeTruthy();
    expect(r.items.some((x) => x.id === 'roller-angle' && x.change === null && x.tips.length > 0)).toBe(true);
  });
  it('危険度の高い構成にはモーターを下げる提案が最優先で出る', () => {
    const fast = { ...base, slots: { ...base.slots, motor: byName('スプリントダッシュモーター').id, gear: byName('超速ギヤ（3.5:1）').id } };
    const r = advise(fast, preset('5レーン テクニカル'));
    if (r.evaluation.jump?.level === '高' || r.evaluation.courseOut?.level === '高') {
      const m = r.items.find((a) => a.id === 'motor-down');
      expect(m).toBeTruthy();
      expect(m!.priority).toBe(3);
    }
  });
  it('提案はまとめて当てられ、同じ所の変更は重ねない', () => {
    const r = advise(base, preset('5レーン テクニカル'));
    const slots = applyAdvice(base.slots, r.items);
    expect(slots).not.toEqual(base.slots);
    const tires = r.items.filter((a) => a.change?.key === 'tire');
    if (tires.length > 1) expect(slots.tire).toBe(tires[0].change!.apply(base.slots).tire);
  });
  it('このコースに関係する知識を返す（全般の知識も含む）', () => {
    const r = advise(base, preset('ジャパンカップ2025'));
    expect(r.related.some((k) => k.id === 'k-jc2025')).toBe(true);
    expect(r.related.some((k) => k.id === 'k-stable-first')).toBe(true);
    expect(r.related.some((k) => k.id === 'k-brake-slope')).toBe(false);
  });
  it('自分のメモもセクションが合えば提案に付く', () => {
    const note = { id: 'n1', title: 'うちのコースのレーンチェンジ', sections: ['laneChange' as const], body: 'リヤ上段を19mmに', sources: [], builtin: false };
    const r = adviseForCourse(base, data.parts, preset('ジャパンカップ2025'), reg, [...BUILTIN_KNOWLEDGE, note]);
    expect(r.items.find((a) => a.id === 'roller-rear-upper')!.knowledge.some((k) => k.id === 'n1')).toBe(true);
  });
  it('サンプル構成の提案を表示（確認用）', () => {
    for (const [b, c] of [[base, '5レーン テクニカル'], [tuned, '5レーン 公式大会'], [tuned, 'ジャパンカップ2025']] as const) {
      const r = advise(b, preset(c));
      console.log(`== ${b.name} / ${c}`, r.demands, r.evaluation.jump?.level, r.evaluation.courseOut?.level);
      for (const a of r.items) console.log(`  [${a.priority}] ${a.title}`, a.effect ? `race ${a.effect.dRace?.toFixed(2)} stab ${a.effect.dStability.toFixed(0)} NG ${a.effect.regulationNg}` : '(tip)', a.knowledge.map((k) => k.id).join(','));
    }
  });
});
