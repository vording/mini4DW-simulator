import type { AppData, MachineBuild, Part, PartCategory, PartMaterial, PartSpec, RegulationSet } from '../types';
import { SCHEMA_VERSION } from '../types';
import { newId } from '../logic/id';
import { emptySlots } from '../logic/parts';
import { DEFAULT_COURSE } from '../logic/course';

const NOW = () => new Date().toISOString();

const MEMO = '目安データです（実物に合わせて編集してください）';

function p(
  name: string,
  category: PartCategory,
  weightG: number | null,
  spec: PartSpec,
  material: PartMaterial = '',
  memo = MEMO,
): Part {
  return {
    id: newId(),
    name,
    category,
    material,
    unitPrice: null,
    weightG,
    spec,
    memo,
    itemNo: null,
    builtin: true,
    updatedAt: NOW(),
  };
}

const REAR = 95;
const MID = 50;
const FRONT = 5;

const chassis = (
  name: string,
  weightG: number,
  lengthMm: number,
  heightMm: number,
  efficiencyPct: number,
  stabilityPt: number,
  motorPosPct: number,
  layout: { wheelbaseMm: number; widthMm: number; batteryPosPct: number; batteryHeightMm: number },
  memo: string,
) =>
  p(
    name,
    'シャーシ',
    weightG,
    { kind: 'chassis', lengthMm, heightMm, groundClearanceMm: 2, efficiencyPct, stabilityPt, motorPosPct, ...layout },
    'プラ',
    `${memo}。${MEMO}`,
  );

const motor = (name: string, rpm: number, stallTorqueMNm: number, memo: string) =>
  p(name, 'モーター', 17, { kind: 'motor', rpm, stallTorqueMNm }, '', `${memo}。回転数は電圧3Vでの無負荷の目安。回転数タブで実測すると正確になります`);

const tire = (name: string, weightG: number, diameterMm: number, grip: number, rollingPct: number, memo: string) =>
  p(name, 'タイヤ', weightG, { kind: 'tire', diameterMm, grip, rollingPct }, 'ゴム', `${memo}。重量はホイール込み4本`);

const roller = (name: string, weightG: number, diameterMm: number, frictionPct: number, material: PartMaterial) =>
  p(name, 'ローラー', weightG, { kind: 'roller', diameterMm, frictionPct }, material, `重量は1個あたり。${MEMO}`);

const effect = (name: string, category: PartCategory, weightG: number, stabilityPt: number, cornerPt: number, material: PartMaterial, memo: string) =>
  p(name, category, weightG, { kind: 'effect', stabilityPt, cornerPt }, material, `${memo}。${MEMO}`);

/**
 * アプリ同梱の汎用パーツ（目安データ）。
 * 重量・回転数・トルク・効果（安定性・コーナー・効率など）はいずれも目安の値で、実物とは異なる。
 */
export function defaultParts(): Part[] {
  const list = [
    // シャーシ：重量はシャフト・ターミナル・ギヤ込みの目安
    chassis('スーパーIIシャーシ', 34, 155, 42, 68, 0, REAR, { wheelbaseMm: 80, widthMm: 60, batteryPosPct: 40, batteryHeightMm: 16 }, 'リヤモーター。軽くて扱いやすい定番'),
    chassis('スーパーXXシャーシ', 37, 160, 42, 68, 2, REAR, { wheelbaseMm: 84, widthMm: 60, batteryPosPct: 40, batteryHeightMm: 16 }, 'リヤモーター。ホイールベースが長め'),
    chassis('スーパーTZ-Xシャーシ', 32, 155, 40, 67, -2, REAR, { wheelbaseMm: 80, widthMm: 60, batteryPosPct: 40, batteryHeightMm: 14 }, 'リヤモーター。軽量・低重心だが剛性は低め'),
    chassis('ARシャーシ', 35, 158, 42, 70, 2, REAR, { wheelbaseMm: 82, widthMm: 64, batteryPosPct: 42, batteryHeightMm: 15 }, 'リヤモーター。剛性が高く駆動効率が良い'),
    chassis('VZシャーシ', 31, 155, 40, 70, 1, REAR, { wheelbaseMm: 82, widthMm: 62, batteryPosPct: 42, batteryHeightMm: 14 }, 'リヤモーター。AR系をさらに軽量化'),
    chassis('FM-Aシャーシ', 35, 158, 42, 70, 4, FRONT, { wheelbaseMm: 82, widthMm: 64, batteryPosPct: 62, batteryHeightMm: 15 }, 'フロントモーター。前寄りの重心で着地が安定'),
    chassis('MSシャーシ', 39, 160, 42, 72, 6, MID, { wheelbaseMm: 82, widthMm: 68, batteryPosPct: 50, batteryHeightMm: 17 }, 'ミッドシップ（両軸モーター）。重心が中央で安定'),
    chassis('MEシャーシ', 36, 160, 42, 74, 7, MID, { wheelbaseMm: 82, widthMm: 66, batteryPosPct: 50, batteryHeightMm: 14 }, 'ミッドシップ（両軸モーター）。軽量・低重心で剛性が高い'),
    chassis('MAシャーシ', 38, 160, 42, 73, 6, MID, { wheelbaseMm: 82, widthMm: 66, batteryPosPct: 50, batteryHeightMm: 15 }, 'ミッドシップ（両軸モーター）。駆動効率が高い'),

    // モーター
    motor('ノーマルモーター', 15000, 3.6, 'キット付属'),
    motor('トルクチューン2モーター', 18000, 7.2, 'トルク型。登りや重いマシンに強い'),
    motor('レブチューン2モーター', 19100, 5.4, '回転型。直線の伸び重視'),
    motor('アトミックチューン2モーター', 18400, 6.6, 'バランス型'),
    motor('ライトダッシュモーター', 21600, 6.4, 'ダッシュ系の入門'),
    motor('ハイパーダッシュ3モーター', 25600, 6.6, 'ダッシュ系の定番'),
    motor('パワーダッシュモーター', 29000, 7.0, 'ハイパワー・トルク寄り'),
    motor('スプリントダッシュモーター', 31900, 6.2, 'ハイパワー・回転寄り'),

    // ギヤ
    p('超速ギヤ（3.5:1）', 'ギア', 3, { kind: 'gear', ratio: 3.5 }, 'プラ', `最高速重視。${MEMO}`),
    p('ハイスピードEXギヤ（3.7:1）', 'ギア', 3, { kind: 'gear', ratio: 3.7 }, 'プラ', `速度と加速のバランス。${MEMO}`),
    p('ハイスピードギヤ（4:1）', 'ギア', 3, { kind: 'gear', ratio: 4.0 }, 'プラ', `加速寄り。${MEMO}`),
    p('標準ギヤ（4.2:1）', 'ギア', 3, { kind: 'gear', ratio: 4.2 }, 'プラ', `キット付属。${MEMO}`),
    p('パワーギヤ（5:1）', 'ギア', 3, { kind: 'gear', ratio: 5.0 }, 'プラ', `トルク重視。登り・重いマシン向け。${MEMO}`),

    // タイヤ
    tire('大径ローハイトタイヤ（ハード）', 18, 31, 0.8, 100, '大径で最高速が伸びる。重く重心が高い'),
    tire('大径ローフリクションタイヤ', 18, 31, 0.6, 85, '大径・低摩擦。よく転がるが空転しやすい'),
    tire('ローハイトタイヤ（ハード）', 14, 26, 0.8, 100, '中径の定番'),
    tire('ローハイトタイヤ（スーパーハード）', 14, 26, 0.65, 92, '跳ねにくく転がりが軽い'),
    tire('ローハイトタイヤ（ソフト）', 14, 26, 1.0, 112, 'グリップが高く発進が強い。転がりは重い'),
    tire('ローハイトタイヤ（ローフリクション）', 14, 26, 0.55, 82, 'コースとの摩擦が小さく伸びる'),
    tire('小径ナロータイヤ', 11, 24, 0.75, 95, '小径・軽量。加速重視で最高速は控えめ'),
    tire('中空ゴム小径タイヤ', 10, 24, 0.9, 105, '小径・軽量でグリップ高め'),

    // 電池
    p('アルカリ電池（2本）', '電池', 46, { kind: 'battery', voltage: 2.8 }, '', `走行中の電圧は目安。${MEMO}`),
    p('ニッケル水素電池（2本）', '電池', 54, { kind: 'battery', voltage: 2.6 }, '', `公式大会の指定電池。走行中の電圧は目安。${MEMO}`),

    // ローラー（重量は1個あたり）
    roller('9mmプラローラー', 0.6, 9, 110, 'プラ'),
    roller('13mmプラローラー', 1.0, 13, 100, 'プラ'),
    roller('13mmベアリングローラー', 1.8, 13, 50, 'アルミ'),
    roller('17mmアルミベアリングローラー', 2.2, 17, 42, 'アルミ'),
    roller('19mmアルミベアリングローラー', 2.6, 19, 38, 'アルミ'),
    roller('19mmプラリング付アルミベアリングローラー', 2.1, 19, 45, 'アルミ'),
    roller('19mm低摩擦プラローラー', 1.3, 19, 70, 'プラ'),
    roller('2段アルミローラー（13-12mm）', 2.4, 13, 60, 'アルミ'),
    roller('ゴムリング付ローラー（13mm）', 1.4, 13, 150, 'ゴム'),

    // ステー
    p('標準フロントステー', 'ステー', 3, { kind: 'stay', mountWidthMm: 85 }, 'プラ', `キット付属。${MEMO}`),
    p('標準リヤステー', 'ステー', 3, { kind: 'stay', mountWidthMm: 85 }, 'プラ', `キット付属。${MEMO}`),
    p('FRPワイドステー', 'ステー', 4, { kind: 'stay', mountWidthMm: 86 }, 'FRP', `19mmローラーで全幅が規定ぎりぎりになる幅。${MEMO}`),
    p('カーボンワイドステー', 'ステー', 3, { kind: 'stay', mountWidthMm: 86 }, 'カーボン', `FRPより軽く硬い。${MEMO}`),
    p('アルミワイドステー', 'ステー', 6, { kind: 'stay', mountWidthMm: 86 }, 'アルミ', `重いが曲がりにくい。${MEMO}`),

    // ベアリング（駆動効率アップ）
    p('620スチールベアリング（4個）', 'ベアリング', 2, { kind: 'bearing', efficiencyGainPct: 2 }, 'ステンレス', `ホイール軸受け。${MEMO}`),
    p('丸穴ボールベアリング（4個）', 'ベアリング', 2.4, { kind: 'bearing', efficiencyGainPct: 4 }, 'ステンレス', `ホイール軸受け。${MEMO}`),
    p('ギヤ用ベアリングセット', 'ベアリング', 1.5, { kind: 'bearing', efficiencyGainPct: 2 }, 'ステンレス', `カウンターギヤなどの軸受け。${MEMO}`),

    // ブレーキ（安定性＋、コーナー−）
    effect('ブレーキスポンジ（1mm）', 'ブレーキ', 1, 6, -2, 'ゴム', '弱めのブレーキ'),
    effect('ブレーキスポンジ（3mm）', 'ブレーキ', 1.5, 10, -5, 'ゴム', '強めのブレーキ。スピードは落ちやすい'),
    effect('リヤブレーキステー＋スポンジ', 'ブレーキ', 4, 12, -4, 'FRP', 'リヤに張り出すブレーキ'),

    // マスダンパー（安定性＋）
    effect('マスダンパー（ライト・5g）', 'マスダンパー', 5, 6, 0, 'ステンレス', '着地の跳ねを抑える'),
    effect('マスダンパー（ヘビー・10g）', 'マスダンパー', 10, 10, 0, 'ステンレス', 'よく効くが重くなる'),
    effect('サイドマスダンパー', 'マスダンパー', 8, 8, 1, 'ステンレス', '左右に付けて横揺れも抑える'),
    effect('ボールリンクマスダンパー', 'マスダンパー', 12, 14, 1, 'ステンレス', '動きが大きく制振効果が高い'),

    // ボディ（空気抵抗）
    p('標準ボディ', 'ボディ', 14, { kind: 'body', dragPct: 100, stabilityPt: 0 }, 'プラ', `キット付属。${MEMO}`),
    p('クリヤーボディ（ポリカ）', 'ボディ', 6, { kind: 'body', dragPct: 100, stabilityPt: 0 }, 'プラ', `軽量。${MEMO}`),
    p('肉抜きボディ', 'ボディ', 9, { kind: 'body', dragPct: 108, stabilityPt: 0 }, 'プラ', `軽いが空気抵抗はやや増える。${MEMO}`),
    p('ウイング付きボディ', 'ボディ', 16, { kind: 'body', dragPct: 118, stabilityPt: 4 }, 'プラ', `ダウンフォースで安定するが抵抗が大きい。${MEMO}`),

    // その他
    effect('フロントスライドダンパー', 'その他', 6, 6, 6, 'FRP', '壁への当たりをいなしてコーナーを抜けやすくする'),
    effect('リヤスライドダンパー', 'その他', 7, 6, 5, 'FRP', '同上（リヤ）'),
    effect('スタビポール（ゴムリング付）', 'その他', 1.5, 4, -2, 'プラ', 'コースアウト防止。壁に当たると減速'),
    effect('フロントアンダーガード', 'その他', 2, 2, 0, 'プラ', '着地時の引っかかり防止'),
  ];
  for (const part of list) part.unitPrice = PRICES[part.name] ?? null;
  return list;
}

/** 目安の価格（円・税込）。ローラーは1個あたり */
const PRICES: Record<string, number> = {
  スーパーIIシャーシ: 660,
  スーパーXXシャーシ: 660,
  'スーパーTZ-Xシャーシ': 660,
  ARシャーシ: 770,
  VZシャーシ: 880,
  'FM-Aシャーシ': 880,
  MSシャーシ: 1100,
  MEシャーシ: 990,
  MAシャーシ: 990,
  ノーマルモーター: 330,
  トルクチューン2モーター: 506,
  レブチューン2モーター: 506,
  アトミックチューン2モーター: 506,
  ライトダッシュモーター: 550,
  ハイパーダッシュ3モーター: 550,
  パワーダッシュモーター: 605,
  スプリントダッシュモーター: 605,
  '超速ギヤ（3.5:1）': 330,
  'ハイスピードEXギヤ（3.7:1）': 330,
  'ハイスピードギヤ（4:1）': 330,
  '標準ギヤ（4.2:1）': 220,
  'パワーギヤ（5:1）': 330,
  '大径ローハイトタイヤ（ハード）': 660,
  大径ローフリクションタイヤ: 660,
  'ローハイトタイヤ（ハード）': 550,
  'ローハイトタイヤ（スーパーハード）': 550,
  'ローハイトタイヤ（ソフト）': 550,
  'ローハイトタイヤ（ローフリクション）': 550,
  小径ナロータイヤ: 550,
  中空ゴム小径タイヤ: 495,
  'アルカリ電池（2本）': 330,
  'ニッケル水素電池（2本）': 1650,
  '9mmプラローラー': 110,
  '13mmプラローラー': 110,
  '13mmベアリングローラー': 330,
  '17mmアルミベアリングローラー': 440,
  '19mmアルミベアリングローラー': 495,
  '19mmプラリング付アルミベアリングローラー': 440,
  '19mm低摩擦プラローラー': 165,
  '2段アルミローラー（13-12mm）': 385,
  'ゴムリング付ローラー（13mm）': 165,
  標準フロントステー: 220,
  標準リヤステー: 220,
  FRPワイドステー: 385,
  カーボンワイドステー: 1320,
  アルミワイドステー: 990,
  '620スチールベアリング（4個）': 660,
  '丸穴ボールベアリング（4個）': 990,
  ギヤ用ベアリングセット: 880,
  'ブレーキスポンジ（1mm）': 330,
  'ブレーキスポンジ（3mm）': 330,
  'リヤブレーキステー＋スポンジ': 660,
  'マスダンパー（ライト・5g）': 440,
  'マスダンパー（ヘビー・10g）': 550,
  サイドマスダンパー: 660,
  ボールリンクマスダンパー: 1100,
  標準ボディ: 440,
  'クリヤーボディ（ポリカ）': 990,
  肉抜きボディ: 440,
  ウイング付きボディ: 660,
  フロントスライドダンパー: 1100,
  リヤスライドダンパー: 1100,
  'スタビポール（ゴムリング付）': 330,
  フロントアンダーガード: 440,
};

/** 初期値は仮の値。必ず公式の最新競技規則で確認すること */
export function defaultRegulationSet(motorNames: string[], name = '公式大会用（仮）'): RegulationSet {
  return {
    id: newId(),
    name,
    limits: {
      lengthMm: { min: null, max: 165 },
      widthMm: { min: null, max: 105 },
      heightMm: { min: null, max: 70 },
      groundClearanceMm: { min: 1, max: null },
      weightG: { min: 90, max: null },
      rollerCount: { min: null, max: 6 },
    },
    allowedMotors: [...new Set(motorNames)],
    allowedBatteries: ['アルカリ電池（2本）', 'ニッケル水素電池（2本）'],
  };
}

export function emptyBuild(name: string): MachineBuild {
  return {
    id: newId(),
    name,
    slots: emptySlots(),
    extraWeightG: 0,
    overrides: { lengthMm: null, widthMm: null, heightMm: null, groundClearanceMm: null },
    memo: '',
  };
}

/** サンプル構成2つ（比較のお試し用） */
export function sampleBuilds(parts: Part[]): [MachineBuild, MachineBuild] {
  const id = (name: string) => parts.find((x) => x.name === name)?.id ?? null;
  const list = (...names: string[]) => names.map(id).filter((x): x is string => x !== null);
  const base = emptyBuild('サンプル：ノーマル');
  base.slots = {
    chassis: id('ARシャーシ'),
    motor: id('トルクチューン2モーター'),
    gear: id('標準ギヤ（4.2:1）'),
    tire: id('ローハイトタイヤ（ハード）'),
    battery: id('アルカリ電池（2本）'),
    frontStay: id('標準フロントステー'),
    rearStay: id('標準リヤステー'),
    frontRollers: list('13mmプラローラー'),
    rearRollers: list('13mmプラローラー'),
    others: list('標準ボディ'),
  };
  base.extraWeightG = 5;
  const tuned: MachineBuild = {
    ...structuredClone(base),
    id: newId(),
    name: 'サンプル：ストレート仕様',
    slots: {
      ...structuredClone(base.slots),
      motor: id('ハイパーダッシュ3モーター'),
      gear: id('超速ギヤ（3.5:1）'),
      tire: id('ローハイトタイヤ（スーパーハード）'),
      frontStay: id('FRPワイドステー'),
      rearStay: id('FRPワイドステー'),
      frontRollers: list('19mmアルミベアリングローラー'),
      rearRollers: list('19mmアルミベアリングローラー', '19mmアルミベアリングローラー'),
      others: list('クリヤーボディ（ポリカ）', '丸穴ボールベアリング（4個）', 'マスダンパー（ライト・5g）', 'ブレーキスポンジ（1mm）'),
    },
  };
  return [base, tuned];
}

export const DEFAULT_RPM_SETTINGS = { multiplier: 1, durationSec: 3 };

export function createDefaultData(): AppData {
  const parts = defaultParts();
  const motorNames = parts.filter((x) => x.category === 'モーター').map((x) => x.name);
  const reg = defaultRegulationSet(motorNames);
  const [base, tuned] = sampleBuilds(parts);
  return {
    schemaVersion: SCHEMA_VERSION,
    parts,
    builds: [base, tuned],
    editingBuildId: tuned.id,
    baseBuildId: base.id,
    regulationSets: [reg],
    activeRegulationSetId: reg.id,
    rpmMeasurements: [],
    rpmSettings: { ...DEFAULT_RPM_SETTINGS },
    course: { ...DEFAULT_COURSE },
  };
}
