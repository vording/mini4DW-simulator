import type { Course, CourseSection, Demand, SectionId } from '../types';

export type { Demand };

/**
 * コースのセクション（立体・特殊な路面など）の一覧と、それぞれがマシンに求めること。
 * 求めること（demand）は 0〜3 の目安で、セクションの数を掛けて足し合わせ、コース全体の傾向にする。
 * - brake：坂やジャンプの前で減速する力（ブレーキ）
 * - landing：着地で跳ねない・姿勢を崩さない力（マスダンパー・跳ねにくいタイヤ・低重心）
 * - hold：浮き上がり・乗り上げを抑えて壁に沿う力（上段ローラー・ダウンスラスト）
 * - corner：コーナーで失速しない力（ローラーの摩擦・径）
 * - topSpeed：直線の最高速
 * - accel：失速からの立ち上がり（加速）
 */

export const DEMAND_LABEL: Record<Demand, string> = {
  brake: '減速（ブレーキ）',
  landing: '着地の安定',
  hold: '浮き・乗り上げ防止',
  corner: 'コーナリング',
  topSpeed: '最高速',
  accel: '加速・立ち上がり',
};

export interface SectionType {
  id: SectionId;
  name: string;
  /** 大会・コースでの呼び名の例 */
  examples: string;
  description: string;
  /** ジャンプとして 1周タイム・飛びすぎの計算に数える */
  jump: boolean;
  demand: Partial<Record<Demand, number>>;
}

export const SECTION_TYPES: SectionType[] = [
  {
    id: 'dragonBack',
    name: 'ドラゴンバック',
    examples: 'ドラゴンバック・ビギニングバンプ・ダブルドラゴン',
    description: '山を越えて飛び出すジャンプ。速いと飛びすぎ、着地で跳ねると次のコーナーで飛び出しやすい',
    jump: true,
    demand: { brake: 3, landing: 3, hold: 1 },
  },
  {
    id: 'jump',
    name: 'ジャンプ台・テーブルトップ',
    examples: 'ジャンプ台・テーブルトップ・バウンシング系',
    description: '台から飛ぶセクション。着地の姿勢と跳ねがポイント',
    jump: true,
    demand: { brake: 2, landing: 3 },
  },
  {
    id: 'steepSlope',
    name: '急な坂（登って飛び出す）',
    examples: 'ヘルクライム・アイガースロープ・ナイアガラスロープ',
    description: '急角度の登り。頂上で減速できないと水平部・下りで飛び出す',
    jump: true,
    demand: { brake: 3, landing: 2, accel: 1 },
  },
  {
    id: 'slope',
    name: 'スロープ（上り下り）',
    examples: 'アップダウン・スロープ',
    description: 'なだらかな上り下り。登りでの失速と下りの加速に注意',
    jump: false,
    demand: { accel: 2, brake: 1, landing: 1 },
  },
  {
    id: 'laneChange',
    name: 'レーンチェンジ（立体）',
    examples: 'レーンチェンジ・スロープレーンチェンジ・レヴズチェンジャー',
    description: '坂を登ってレーンを乗り換える。頂点で浮いて壁に当たりやすい',
    jump: false,
    demand: { hold: 3, brake: 1, landing: 1 },
  },
  {
    id: 'bank',
    name: 'バンク',
    examples: 'バンク・バンクアプローチ・デジタルカーブのバンク',
    description: '傾いたコーナー。速度を保ったまま曲がれるが、バンクの出入りで姿勢が乱れやすい',
    jump: false,
    demand: { hold: 1, corner: 1, topSpeed: 1 },
  },
  {
    id: 'wave',
    name: 'ウェーブ',
    examples: 'ウェーブセクション',
    description: '左右に波打つ直線。コーナリング性能が低いと大きく減速し、立体の後にあると飛び出しやすい',
    jump: false,
    demand: { corner: 2, landing: 1 },
  },
  {
    id: 'rocking',
    name: '揺れる・跳ねる直線',
    examples: 'ロッキングストレート・ブルンストレート・バウンシングストレート',
    description: '路面が上下に揺れる・波打つ直線。跳ねると失速し、姿勢を崩しやすい',
    jump: false,
    demand: { landing: 2, hold: 1 },
  },
  {
    id: 'rolling',
    name: 'ねじれる坂',
    examples: 'ローリングライズ・ローリングフォール・スカイスパイラル',
    description: '傾きながら上り下りする。ローラーが浮いて乗り上げやすい',
    jump: false,
    demand: { hold: 2, landing: 1 },
  },
  {
    id: 'longStraight',
    name: '長い直線',
    examples: 'ロングストレート',
    description: '最高速が伸びるほど速い。ただし次のセクションへの進入も速くなる',
    jump: false,
    demand: { topSpeed: 3 },
  },
  {
    id: 'technical',
    name: '連続コーナー',
    examples: 'S字・ヘアピン・デジタルカーブ',
    description: 'コーナーが続く。ローラーの摩擦が少なく、立ち上がりの加速が良いほど速い',
    jump: false,
    demand: { corner: 3, accel: 2 },
  },
];

export const SECTION_BY_ID = Object.fromEntries(SECTION_TYPES.map((s) => [s.id, s])) as Record<SectionId, SectionType>;

export const MAX_SECTION_COUNT = 20;

export function isSectionId(v: unknown): v is SectionId {
  return typeof v === 'string' && v in SECTION_BY_ID;
}

/** ジャンプとして数えるセクションの数 */
export function jumpSections(sections: CourseSection[]): number {
  return sections.reduce((a, s) => a + (SECTION_BY_ID[s.type].jump ? s.count : 0), 0);
}

/** セクションを足す・減らす（0 になったら消す） */
export function changeSection(sections: CourseSection[], type: SectionId, delta: number): CourseSection[] {
  const cur = sections.find((s) => s.type === type)?.count ?? 0;
  const next = Math.max(0, Math.min(MAX_SECTION_COUNT, cur + delta));
  const rest = sections.filter((s) => s.type !== type);
  if (next === 0) return rest;
  // 一覧の順番（SECTION_TYPES の順）にそろえる
  return [...rest, { type, count: next }].sort(
    (a, b) => SECTION_TYPES.findIndex((t) => t.id === a.type) - SECTION_TYPES.findIndex((t) => t.id === b.type),
  );
}

/**
 * セクションを変えたコース。ジャンプの数はジャンプ系セクションの数にそろえる
 * （ジャンプ系セクションがないときは、以前に入力したジャンプの数を残す）。
 */
export function withSections(course: Course, sections: CourseSection[]): Course {
  const jumps = jumpSections(sections);
  const hadJumpSections = jumpSections(course.sections) > 0;
  return {
    ...course,
    name: 'カスタム',
    sections,
    jumpCount: jumps > 0 || hadJumpSections ? Math.min(30, jumps) : course.jumpCount,
    jumpAngleDeg: jumps > 0 && course.jumpAngleDeg === 0 ? 15 : course.jumpAngleDeg,
  };
}

export type DemandLevel = 0 | 1 | 2 | 3;
export const LEVEL_LABEL = ['—', '低', '中', '高'] as const;

/** コースがマシンに求めることの強さ（0〜3）。セクションの合計に、直線の割合・コーナーの多さを加える */
export function courseDemands(course: Course): Record<Demand, DemandLevel> {
  const sum: Record<Demand, number> = { brake: 0, landing: 0, hold: 0, corner: 0, topSpeed: 0, accel: 0 };
  for (const s of course.sections) {
    for (const [k, v] of Object.entries(SECTION_BY_ID[s.type].demand)) sum[k as Demand] += v * s.count;
  }
  // セクションを入れていないときは、ジャンプの数を「ジャンプ台」とみなす
  if (course.sections.length === 0 && course.jumpCount > 0) {
    sum.brake += 2 * course.jumpCount;
    sum.landing += 3 * course.jumpCount;
  }
  if (course.straightPct >= 65) sum.topSpeed += 3;
  else if (course.straightPct >= 50) sum.topSpeed += 1;
  const cornersPer10m = (course.cornerCount / course.lengthM) * 10;
  if (cornersPer10m >= 2.5) sum.corner += 3;
  else if (cornersPer10m >= 1.8) sum.corner += 1;
  const level = (v: number): DemandLevel => (v >= 6 ? 3 : v >= 3 ? 2 : v > 0 ? 1 : 0);
  return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, level(v)])) as Record<Demand, DemandLevel>;
}
