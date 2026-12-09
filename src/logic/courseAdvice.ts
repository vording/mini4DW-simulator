import type { BuildSlots, Course, Demand, KnowledgeNote, MachineBuild, Part, RegulationSet, SectionId } from '../types';
import { adviseGear, evaluateBuild, type Evaluation } from './advisor';
import { toMachineSpec } from './build';
import { fitIssue } from './compat';
import { COG_HEIGHT_REF } from './course';
import { checkMachine, summarize } from './regulation';
import { rollerKey, sideRollers, specValue } from './parts';
import { courseDemands, DEMAND_LABEL, SECTION_BY_ID, type DemandLevel } from './sections';

/**
 * コースに合わせたパーツ交換・セッティング調整の提案（ルールベース）。
 * コースのセクションから「求めること」（減速・着地・浮き防止・コーナー・最高速・加速）の強さを出し、
 * 今のマシンの状態（危険度・装着パーツ）と比べて、足りないところを補う変更を作る。
 * 変更はアプリのシミュレーションで効果（レースタイム・安定性・危険度）を計算し、根拠の知識を付ける。
 */

export interface AdviceEffect {
  dRace: number | null;
  dStability: number;
  dCorner: number | null;
  dWeight: number;
  jumpRisk: number | null;
  courseOutRisk: number | null;
  regulationNg: boolean;
}

export interface AdviceChange {
  /** 同じ所をいじる提案を重ねないためのキー（例：'tire', 'brake'） */
  key: string;
  description: string;
  apply: (slots: BuildSlots) => BuildSlots;
}

export interface Advice {
  id: string;
  /** 3 = まずやる、2 = おすすめ、1 = 余裕があれば */
  priority: 1 | 2 | 3;
  demand: Demand;
  title: string;
  reason: string;
  change: AdviceChange | null;
  /** change を今の構成に当てたときの効果 */
  effect: AdviceEffect | null;
  /** パーツでは表せない調整（ローラーの角度など） */
  tips: string[];
  knowledge: KnowledgeNote[];
}

export interface CourseAdvice {
  demands: Record<Demand, DemandLevel>;
  /** 求めることごとに、効いているセクション */
  demandSections: Record<Demand, SectionId[]>;
  evaluation: Evaluation;
  items: Advice[];
  /** このコースに関係する知識（提案に付かなかったものも含む） */
  related: KnowledgeNote[];
}

const NAMES = {
  brakeLight: 'ブレーキスポンジ（1mm）',
  brakeHeavy: 'ブレーキスポンジ（3mm）',
  damperLight: 'マスダンパー（ライト・5g）',
  damperHeavy: 'ボールリンクマスダンパー',
  frontDamper: 'フロントマスダンパー（ライト・5g）',
  hardTire: 'ローハイトタイヤ（スーパーハード）',
  lfTire: 'ローハイトタイヤ（ローフリクション）',
  lfTireLarge: '大径ローフリクションタイヤ',
  roller19: '19mmアルミベアリングローラー',
  roller13: '13mmベアリングローラー',
  clearBody: 'クリヤーボディ（ポリカ）',
  bearing: '丸穴ボールベアリング（4個）',
  slideDamper: 'フロントスライドダンパー',
};

export function adviseForCourse(
  build: MachineBuild,
  parts: Part[],
  course: Course,
  reg: RegulationSet,
  knowledge: KnowledgeNote[],
): CourseAdvice {
  const demands = courseDemands(course);
  const evaluation = evaluateBuild(build, parts, course);
  const byId = new Map(parts.map((p) => [p.id, p]));
  const chassis = build.slots.chassis ? byId.get(build.slots.chassis) : undefined;
  const s = build.slots;
  const find = (name: string) => {
    const p = parts.find((x) => x.name === name);
    return p && fitIssue(p, chassis) === null ? p : undefined;
  };
  const others = s.others.map((id) => byId.get(id)).filter((p): p is Part => !!p);
  const has = (cat: Part['category']) => others.filter((p) => p.category === cat);
  const tire = s.tire ? byId.get(s.tire) : undefined;
  const jump = evaluation.jump;
  const out = evaluation.courseOut;
  const stats = evaluation.stats;

  // 求めることごとに効いているセクション
  const demandSections = { brake: [], landing: [], hold: [], corner: [], topSpeed: [], accel: [] } as Record<Demand, SectionId[]>;
  for (const sec of course.sections) {
    for (const [d, v] of Object.entries(SECTION_BY_ID[sec.type].demand)) if (v >= 2) demandSections[d as Demand].push(sec.type);
  }
  const why = (d: Demand) => {
    const names = demandSections[d].map((id) => SECTION_BY_ID[id].name);
    return names.length > 0 ? `${names.join('・')}がある` : `${DEMAND_LABEL[d]}が必要なコース`;
  };

  const items: Omit<Advice, 'effect' | 'knowledge'>[] = [];
  const add = (a: Omit<Advice, 'effect' | 'knowledge'>) => items.push(a);
  const addOther = (p: Part): AdviceChange['apply'] => (x) => ({ ...x, others: [...x.others, p.id] });
  const setSlot = (key: keyof BuildSlots, id: string): AdviceChange['apply'] => (x) => ({ ...x, [key]: id });

  // ---- 減速（ブレーキ） ----
  const brakes = has('ブレーキ');
  if (demands.brake >= 2 && brakes.length === 0) {
    const strong = demands.brake === 3 && jump?.level === '高';
    const p = find(strong ? NAMES.brakeHeavy : NAMES.brakeLight);
    if (p) {
      add({
        id: 'brake-add',
        priority: jump?.level === '高' ? 3 : 2,
        demand: 'brake',
        title: `ブレーキを付ける（${p.name}）`,
        reason: `${why('brake')}のに、ブレーキが付いていません。${jump ? `ジャンプでの飛びすぎは「${jump.level}」です。` : ''}坂の手前で減速できると飛び出しにくくなります。`,
        change: { key: 'brake', description: `${p.name}を追加`, apply: addOther(p) },
        tips: ['ステーの底に付けて、坂でだけ路面に触れる高さに合わせる（平らな所で触れるとタイムが落ちる）'],
      });
    }
  }
  if (demands.brake <= 1 && brakes.length > 0 && (jump === null || jump.level === '低') && (out === null || out.level === '低')) {
    const p = brakes[0];
    add({
      id: 'brake-remove',
      priority: 1,
      demand: 'topSpeed',
      title: `ブレーキを外して速度を出す（${p.name}）`,
      reason: '減速が必要なセクションが少なく、危険度も低いので、ブレーキは外しても大丈夫そうです。',
      change: {
        key: 'brake',
        description: `${p.name}を外す`,
        apply: (x) => {
          const i = x.others.indexOf(p.id);
          return i < 0 ? x : { ...x, others: x.others.filter((_, j) => j !== i) };
        },
      },
      tips: [],
    });
  }

  // ---- 着地の安定 ----
  const dampers = has('マスダンパー');
  if (demands.landing >= 2 && dampers.length === 0) {
    const heavy = demands.landing === 3 && jump?.level === '高';
    const p = find(heavy ? NAMES.damperHeavy : NAMES.damperLight);
    if (p) {
      add({
        id: 'damper-add',
        priority: jump && jump.level !== '低' ? 3 : 2,
        demand: 'landing',
        title: `マスダンパーを付ける（${p.name}）`,
        reason: `${why('landing')}ので、着地で跳ねないことが大事です。マスダンパーが付いていません。`,
        change: { key: 'damper', description: `${p.name}を追加`, apply: addOther(p) },
        tips: ['低い位置に付けると重心も下がる'],
      });
    }
  } else if (demands.landing === 3 && jump?.level === '高' && dampers.length > 0 && dampers.length < 3) {
    const p = find(NAMES.frontDamper);
    if (p && !dampers.some((d) => d.id === p.id)) {
      add({
        id: 'damper-front',
        priority: 2,
        demand: 'landing',
        title: `前にもマスダンパーを付ける（${p.name}）`,
        reason: 'ジャンプでの飛びすぎが「高」のままです。前後で跳ねを抑えると着地が安定します。',
        change: { key: 'damper-front', description: `${p.name}を追加`, apply: addOther(p) },
        tips: [],
      });
    }
  }
  if (demands.landing >= 2 && tire) {
    const dia = specValue(tire.spec, 'diameterMm');
    const soft = (specValue(tire.spec, 'grip') ?? 0) >= 0.9;
    const target = find(NAMES.hardTire);
    if (target && target.id !== tire.id && ((dia !== null && dia >= 30) || soft)) {
      add({
        id: 'tire-landing',
        priority: 2,
        demand: 'landing',
        title: `跳ねにくいタイヤにする（${target.name}）`,
        reason:
          dia !== null && dia >= 30
            ? `大径タイヤ（${dia}mm）は重心が高く、飛距離も伸びます。${why('landing')}ので、中径の硬いタイヤが安定します。`
            : `柔らかいタイヤ（${tire.name}）は着地で跳ねやすいです。`,
        change: { key: 'tire', description: `タイヤを${target.name}に交換`, apply: setSlot('tire', target.id) },
        tips: [],
      });
    }
  }
  const cogH = evaluation.cog?.heightMm ?? null;
  if (demands.landing >= 2 && cogH !== null && cogH > COG_HEIGHT_REF + 1) {
    const body = others.find((p) => p.category === 'ボディ');
    const clear = find(NAMES.clearBody);
    if (clear && body && body.id !== clear.id && (body.weightG ?? 0) > (clear.weightG ?? 0)) {
      add({
        id: 'body-light',
        priority: 1,
        demand: 'landing',
        title: `軽いボディにして重心を下げる（${clear.name}）`,
        reason: `重心の高さが ${cogH.toFixed(1)}mm と高めです。高い位置の重さを減らすとジャンプで飛びにくくなります。`,
        change: {
          key: 'body',
          description: `ボディを${clear.name}に交換`,
          apply: (x) => ({ ...x, others: [...x.others.filter((id) => id !== body.id), clear.id] }),
        },
        tips: [],
      });
    }
  }

  // ---- 浮き・乗り上げ防止 ----
  if (demands.hold >= 2) {
    const rear = sideRollers(s, 'rear');
    const front = sideRollers(s, 'front');
    const lower = rear.find((r) => r.tier === 'Lower')?.id;
    const upper = find(NAMES.roller19) ?? find(NAMES.roller13);
    if (rear.length > 0 && !rear.some((r) => r.tier === 'Upper') && upper) {
      const pick = lower ? byId.get(lower) ?? upper : upper;
      add({
        id: 'roller-rear-upper',
        priority: demands.hold === 3 ? 3 : 2,
        demand: 'hold',
        title: `リヤに上段ローラーを足す（${pick.name}）`,
        reason: `${why('hold')}ので、マシンが浮いたときに上の段のローラーがフェンスに当たって飛び出しを防ぎます。`,
        change: { key: 'rearRollerUpper', description: `リヤ上段に${pick.name}`, apply: setSlot(rollerKey('rear', 'Upper'), pick.id) },
        tips: [],
      });
    }
    const small = find(NAMES.roller13);
    if (demands.hold === 3 && front.length > 0 && !front.some((r) => r.tier === 'Upper') && small) {
      add({
        id: 'roller-front-upper',
        priority: 2,
        demand: 'hold',
        title: `フロントにも上段ローラーを足す（${small.name}）`,
        reason: '浮き上がりやすいセクションが多いコースです。前の上段は小径にすると全幅を増やさずに済みます。',
        change: { key: 'frontRollerUpper', description: `フロント上段に${small.name}`, apply: setSlot(rollerKey('front', 'Upper'), small.id) },
        tips: [],
      });
    }
    if (course.sections.some((x) => x.type === 'laneChange' || x.type === 'rolling')) {
      add({
        id: 'roller-angle',
        priority: demands.hold === 3 ? 2 : 1,
        demand: 'hold',
        title: 'フロントローラーに下向きの角度を付ける',
        reason: 'レーンチェンジ・ねじれる坂の頂点で浮いて壁に当たるのを防ぎます（アプリの計算には入っていない調整です）。',
        change: null,
        tips: ['角度調整プレートなどで1〜3度ほど下向きに（付けすぎると直線で遅くなる）'],
      });
    }
  }

  // ---- コーナリング ----
  if (demands.corner >= 2) {
    const all = [...sideRollers(s, 'front'), ...sideRollers(s, 'rear')];
    const draggy = all.some((r) => (specValue(byId.get(r.id)?.spec ?? { kind: 'none' }, 'frictionPct') ?? 100) > 60);
    const target = find(NAMES.roller19);
    if (all.length > 0 && draggy && target) {
      add({
        id: 'roller-bearing',
        priority: 2,
        demand: 'corner',
        title: `ローラーをベアリング入りにする（${target.name}）`,
        reason: `${why('corner')}ので、壁に当たったときの摩擦が小さいローラーほど失速しません。今は摩擦の大きいローラーが付いています。`,
        change: {
          key: 'rollers',
          description: `付いているローラーを全部${target.name}に`,
          apply: (x) => {
            const next = { ...x };
            for (const side of ['front', 'rear'] as const) for (const r of sideRollers(x, side)) next[rollerKey(side, r.tier)] = target.id;
            return next;
          },
        },
        tips: [],
      });
    }
    const slide = find(NAMES.slideDamper);
    if (demands.corner === 3 && slide && !s.others.includes(slide.id)) {
      add({
        id: 'slide-damper',
        priority: 1,
        demand: 'corner',
        title: `スライドダンパーで壁への当たりをいなす（${slide.name}）`,
        reason: 'コーナーが多いコースです。壁に当たったときの衝撃を逃がして、失速と跳ねを減らします。',
        change: { key: 'slide', description: `${slide.name}を追加`, apply: addOther(slide) },
        tips: [],
      });
    }
  }

  // ---- 最高速 ----
  const safe = (jump === null || jump.level !== '高') && (out === null || out.level !== '高');
  if (demands.topSpeed >= 2 && safe) {
    const dia = tire ? specValue(tire.spec, 'diameterMm') : null;
    const rolling = tire ? specValue(tire.spec, 'rollingPct') ?? 100 : 100;
    const target = find(dia !== null && dia >= 30 ? NAMES.lfTireLarge : NAMES.lfTire);
    if (tire && target && target.id !== tire.id && rolling > 85) {
      add({
        id: 'tire-lf',
        priority: 1,
        demand: 'topSpeed',
        title: `転がりの軽いタイヤにする（${target.name}）`,
        reason: `${why('topSpeed')}ので、路面との摩擦が小さいタイヤで直線が伸びます。`,
        change: { key: 'tire', description: `タイヤを${target.name}に交換`, apply: setSlot('tire', target.id) },
        tips: [],
      });
    }
    const bearing = find(NAMES.bearing);
    if (bearing && !others.some((p) => p.category === 'ベアリング')) {
      add({
        id: 'bearing',
        priority: 1,
        demand: 'topSpeed',
        title: `ホイールにベアリングを入れる（${bearing.name}）`,
        reason: '駆動のロスが減り、加速も最高速も良くなります。',
        change: { key: 'bearing', description: `${bearing.name}を追加`, apply: addOther(bearing) },
        tips: [],
      });
    }
  }

  // ---- モーター（危険度が高ければ遅く、低ければ速く） ----
  const motor = s.motor ? byId.get(s.motor) : undefined;
  if (motor) {
    const rpm = specValue(motor.spec, 'rpm') ?? 0;
    const motors = parts.filter((p) => p.category === 'モーター' && p.id !== motor.id && fitIssue(p, chassis) === null);
    const risky = (jump?.level === '高' ? 1 : 0) + (out?.level === '高' ? 1 : 0);
    const tryMotor = (p: Part) => evaluateBuild({ ...build, slots: { ...s, motor: p.id } }, parts, course);
    if (risky > 0) {
      // 遅いモーターの中で、危険度が「高」でなくなるもののうち一番速いもの
      const cands = motors
        .filter((p) => (specValue(p.spec, 'rpm') ?? 0) < rpm)
        .map((p) => ({ p, e: tryMotor(p) }))
        .filter(({ e }) => e.jump?.level !== '高' && e.courseOut?.level !== '高')
        .sort((a, b) => (a.e.lap?.raceTime ?? Infinity) - (b.e.lap?.raceTime ?? Infinity));
      const best = cands[0];
      if (best) {
        add({
          id: 'motor-down',
          priority: 3,
          demand: 'brake',
          title: `モーターを1段おとなしくする（${best.p.name}）`,
          reason: `今のモーターでは${jump?.level === '高' ? 'ジャンプでの飛びすぎ' : 'コーナーでのコースアウト'}の危険度が「高」です。完走できなければタイムは出ないので、まずは安定させます。`,
          change: { key: 'motor', description: `モーターを${best.p.name}に交換`, apply: setSlot('motor', best.p.id) },
          tips: [],
        });
      }
    } else if ((jump === null || jump.level === '低') && (out === null || out.level === '低') && demands.topSpeed >= 2) {
      const ref = evaluation.lap?.raceTime ?? null;
      const cands = motors
        .filter((p) => (specValue(p.spec, 'rpm') ?? 0) > rpm)
        .map((p) => ({ p, e: tryMotor(p) }))
        .filter(({ e }) => e.jump?.level !== '高' && e.courseOut?.level !== '高' && ref !== null && (e.lap?.raceTime ?? Infinity) < ref - 0.05)
        .sort((a, b) => (a.e.lap?.raceTime ?? Infinity) - (b.e.lap?.raceTime ?? Infinity));
      const best = cands[0];
      if (best) {
        add({
          id: 'motor-up',
          priority: 1,
          demand: 'topSpeed',
          title: `モーターを上げる（${best.p.name}）`,
          reason: '危険度に余裕があり、直線で稼げるコースです。上げても危険度が「高」にならない範囲で一番速いモーターです。',
          change: { key: 'motor', description: `モーターを${best.p.name}に交換`, apply: setSlot('motor', best.p.id) },
          tips: ['上げたら試走で着地とコーナーを確認する'],
        });
      }
    }
  }

  // ---- ギヤ比（このコースで一番速いもの） ----
  const gear = adviseGear(build, parts, course);
  const cur = gear.options.find((o) => o.current);
  if (gear.best && cur && !gear.best.current && cur.lapTime !== null && gear.best.lapTime !== null && cur.lapTime - gear.best.lapTime >= 0.02) {
    const g = gear.best;
    const gain = cur.lapTime - gear.best.lapTime;
    add({
      id: 'gear',
      priority: gain >= 0.1 ? 2 : 1,
      demand: g.ratio > (cur.ratio ?? 0) ? 'accel' : 'topSpeed',
      title: `ギヤ比を${g.ratio}:1にする（${g.part.name}）`,
      reason: `このコースの長さ・直線の割合・コーナーの数では、${g.ratio > cur.ratio ? '加速寄り' : '最高速寄り'}のギヤの方が1周 ${gain.toFixed(2)}秒速い計算です。`,
      change: { key: 'gear', description: `ギヤを${g.part.name}に交換`, apply: setSlot('gear', g.part.id) },
      tips: [],
    });
  }

  // ---- 効果の計算と知識の割り当て ----
  const ref = evaluation;
  const sectionSet = new Set(course.sections.map((x) => x.type));
  const relevant = (n: KnowledgeNote) => n.sections.length === 0 || n.sections.some((x) => sectionSet.has(x));
  const related = knowledge.filter(relevant);
  const full: Advice[] = items.map((a) => {
    let effect: AdviceEffect | null = null;
    if (a.change) {
      const e = evaluateBuild({ ...build, slots: a.change.apply(s) }, parts, course);
      effect = {
        dRace: e.lap && ref.lap ? e.lap.raceTime - ref.lap.raceTime : null,
        dStability: e.stats.stability - stats.stability,
        dCorner: e.stats.corner !== null && stats.corner !== null ? e.stats.corner - stats.corner : null,
        dWeight: e.stats.weightG - stats.weightG,
        jumpRisk: e.jump?.score ?? null,
        courseOutRisk: e.courseOut?.score ?? null,
        regulationNg: summarize(checkMachine(toMachineSpec(e.stats), reg)).ng > 0,
      };
    }
    // 同じ「求めること」の知識のうち、このコースのセクションに関係するもの（セクションが重なるものを先に、最大3件）。
    // 自分のメモは「求めること」を持たないので、効いているセクションが重なれば付ける
    const secs = demandSections[a.demand];
    const overlap = (n: KnowledgeNote) => n.sections.some((x) => secs.includes(x));
    const notes = related
      .filter((n) => (n.builtin ? (n.demands ?? []).includes(a.demand) : overlap(n)))
      .sort((x, y) => Number(!x.builtin) * -2 + Number(!y.builtin) * 2 + Number(overlap(y)) - Number(overlap(x)))
      .slice(0, 3);
    return { ...a, effect, knowledge: notes };
  });

  // 車検 NG になる変更は下げる。並びは優先度 → タイム
  full.sort(
    (a, b) =>
      Number(a.effect?.regulationNg ?? false) - Number(b.effect?.regulationNg ?? false) ||
      b.priority - a.priority ||
      Number(a.change === null) - Number(b.change === null) ||
      (a.effect?.dRace ?? 0) - (b.effect?.dRace ?? 0),
  );
  return { demands, demandSections, evaluation, items: full, related };
}

/** 選んだ提案をまとめて当てる（同じキーの変更は先のものだけ） */
export function applyAdvice(slots: BuildSlots, items: Advice[]): BuildSlots {
  const keys = new Set<string>();
  let next = slots;
  for (const a of items) {
    if (!a.change || keys.has(a.change.key)) continue;
    keys.add(a.change.key);
    next = a.change.apply(next);
  }
  return next;
}
