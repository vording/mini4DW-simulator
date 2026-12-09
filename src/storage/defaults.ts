import type { AppData, MachineBuild, Part, PartCategory, PartMaterial, PartSpec, RegulationSet } from '../types';
import { SCHEMA_VERSION } from '../types';
import { newId } from '../logic/id';
import { emptySlots, rollersFromList } from '../logic/parts';
import { cloneCourse, DEFAULT_COURSE } from '../logic/course';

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

interface ChassisData {
  weightG: number;
  /** 全長・全高・最低地上高 */
  lengthMm: number;
  heightMm: number;
  groundClearanceMm: number;
  efficiencyPct: number;
  stabilityPt: number;
  motorPosPct: number;
  wheelbaseMm: number;
  /** 左右のタイヤの間の本体の幅 */
  widthMm: number;
  batteryPosPct: number;
  batteryHeightMm: number;
  treadFrontMm: number;
  treadRearMm: number;
  kitGearRatio: number;
}

const chassis = (name: string, d: ChassisData, memo: string) => {
  const { weightG, ...spec } = d;
  return p(name, 'シャーシ', weightG, { kind: 'chassis', ...spec }, 'プラ', `${memo}。${MEMO}`);
};

const motor = (name: string, rpm: number, stallTorqueMNm: number, shafts: 1 | 2, memo: string, official?: string) =>
  p(
    name,
    'モーター',
    shafts === 2 ? 19 : 17,
    { kind: 'motor', rpm, stallTorqueMNm, shafts },
    '',
    `${memo}。${official ? `公式の回転数（推奨負荷時）は ${official}r/min。` : ''}アプリの回転数は電圧3V・無負荷の目安。回転数タブで実測すると正確になります`,
  );

const gear = (name: string, ratio: number, shafts: 1 | 2, memo: string) =>
  p(name, 'ギア', 3, { kind: 'gear', ratio, shafts }, 'プラ', `${shafts === 2 ? '両軸（ミッドシップ）シャーシ用' : '片軸シャーシ用'}。${memo}。${MEMO}`);

const tire = (name: string, weightG: number, diameterMm: number, widthMm: number, grip: number, rollingPct: number, memo: string) =>
  p(name, 'タイヤ', weightG, { kind: 'tire', diameterMm, grip, rollingPct, widthMm }, 'ゴム', `${memo}。重量はホイール込み4本`);

const roller = (name: string, weightG: number, diameterMm: number, frictionPct: number, material: PartMaterial) =>
  p(name, 'ローラー', weightG, { kind: 'roller', diameterMm, frictionPct }, material, `重量は1個あたり。${MEMO}`);

const effect = (
  name: string,
  category: PartCategory,
  weightG: number,
  stabilityPt: number,
  cornerPt: number,
  posPct: number,
  material: PartMaterial,
  memo: string,
) => p(name, category, weightG, { kind: 'effect', stabilityPt, cornerPt, posPct }, material, `${memo}。${MEMO}`);

/** 前バンパー・後バンパーの位置（前軸 0 〜 後軸 100） */
const FRONT_END = -15;
const REAR_END = 115;

/**
 * アプリ同梱の汎用パーツ（目安データ）。
 * 重量・回転数・トルク・効果（安定性・コーナー・効率など）はいずれも目安の値で、実物とは異なる。
 * シャーシの全長・ホイールベース・トレッド・最低地上高・標準ギヤ比はタミヤのシャーシセレクトガイドを参考にした値
 * （記載が確認できなかったものは推定）。
 */
export function defaultParts(): Part[] {
  const list = [
    // シャーシ：重量はシャフト・ターミナル・ギヤ込みの目安
    chassis('スーパーIIシャーシ', { weightG: 34, lengthMm: 155, heightMm: 42, groundClearanceMm: 2, efficiencyPct: 68, stabilityPt: 0, motorPosPct: REAR, wheelbaseMm: 80, widthMm: 52, batteryPosPct: 40, batteryHeightMm: 16, treadFrontMm: 64, treadRearMm: 64, kitGearRatio: 4.2 }, 'リヤモーター。軽くて扱いやすい定番'),
    chassis('スーパーXXシャーシ', { weightG: 37, lengthMm: 160, heightMm: 42, groundClearanceMm: 2, efficiencyPct: 68, stabilityPt: 2, motorPosPct: REAR, wheelbaseMm: 84, widthMm: 52, batteryPosPct: 40, batteryHeightMm: 16, treadFrontMm: 64, treadRearMm: 64, kitGearRatio: 3.5 }, 'リヤモーター。ホイールベースが長め'),
    chassis('スーパーTZ-Xシャーシ', { weightG: 32, lengthMm: 155, heightMm: 40, groundClearanceMm: 2, efficiencyPct: 67, stabilityPt: -2, motorPosPct: REAR, wheelbaseMm: 82, widthMm: 52, batteryPosPct: 40, batteryHeightMm: 14, treadFrontMm: 64, treadRearMm: 64, kitGearRatio: 4 }, 'リヤモーター。軽量・低重心だが剛性は低め'),
    chassis('ARシャーシ', { weightG: 35, lengthMm: 155, heightMm: 42, groundClearanceMm: 5, efficiencyPct: 70, stabilityPt: 2, motorPosPct: REAR, wheelbaseMm: 82, widthMm: 55, batteryPosPct: 42, batteryHeightMm: 15, treadFrontMm: 67, treadRearMm: 67, kitGearRatio: 4.2 }, 'リヤモーター。剛性が高く駆動効率が良い'),
    chassis('VZシャーシ', { weightG: 31, lengthMm: 158, heightMm: 40, groundClearanceMm: 2.5, efficiencyPct: 70, stabilityPt: 1, motorPosPct: REAR, wheelbaseMm: 80, widthMm: 47, batteryPosPct: 42, batteryHeightMm: 14, treadFrontMm: 59.5, treadRearMm: 65.5, kitGearRatio: 3.5 }, 'リヤモーター。コンパクトで低重心・軽量'),
    chassis('FM-Aシャーシ', { weightG: 35, lengthMm: 150, heightMm: 42, groundClearanceMm: 2.5, efficiencyPct: 70, stabilityPt: 4, motorPosPct: FRONT, wheelbaseMm: 83, widthMm: 47, batteryPosPct: 62, batteryHeightMm: 15, treadFrontMm: 59.5, treadRearMm: 59.5, kitGearRatio: 3.5 }, 'フロントモーター。前寄りの重心で着地が安定'),
    chassis('MSシャーシ', { weightG: 39, lengthMm: 152, heightMm: 42, groundClearanceMm: 4, efficiencyPct: 72, stabilityPt: 6, motorPosPct: MID, wheelbaseMm: 80, widthMm: 55, batteryPosPct: 50, batteryHeightMm: 17, treadFrontMm: 67, treadRearMm: 69, kitGearRatio: 4 }, 'ミッドシップ（両軸モーター）。3分割構造で重心が中央'),
    chassis('MEシャーシ', { weightG: 36, lengthMm: 156, heightMm: 42, groundClearanceMm: 2.5, efficiencyPct: 74, stabilityPt: 7, motorPosPct: MID, wheelbaseMm: 80, widthMm: 48, batteryPosPct: 50, batteryHeightMm: 14, treadFrontMm: 60, treadRearMm: 66, kitGearRatio: 3.5 }, 'ミッドシップ（両軸モーター）。軽量・低重心で剛性が高い'),
    chassis('MAシャーシ', { weightG: 38, lengthMm: 156, heightMm: 42, groundClearanceMm: 2.2, efficiencyPct: 73, stabilityPt: 6, motorPosPct: MID, wheelbaseMm: 80, widthMm: 47, batteryPosPct: 50, batteryHeightMm: 15, treadFrontMm: 59.5, treadRearMm: 59.5, kitGearRatio: 3.5 }, 'ミッドシップ（両軸モーター）。一体型で駆動効率が高い'),

    // モーター（片軸：リヤ・フロントモーターのシャーシ用）
    motor('ノーマルモーター', 15000, 3.6, 1, 'キット付属'),
    motor('トルクチューン2モーター', 18000, 7.2, 1, 'トルク型。登りや重いマシンに強い', '12,300〜14,700'),
    motor('レブチューン2モーター', 19100, 5.4, 1, '回転型。直線の伸び重視', '13,400〜15,200'),
    motor('アトミックチューン2モーター', 18400, 6.6, 1, 'バランス型', '12,700〜14,900'),
    motor('ライトダッシュモーター', 21600, 6.4, 1, 'ダッシュ系の入門'),
    motor('ハイパーダッシュ3モーター', 25600, 6.6, 1, 'ダッシュ系の定番', '17,200〜21,200'),
    motor('パワーダッシュモーター', 29000, 7.0, 1, 'ハイパワー・トルク寄り'),
    motor('スプリントダッシュモーター', 31900, 6.2, 1, 'ハイパワー・回転寄り'),
    // モーター（両軸：ミッドシップのシャーシ用）
    motor('ノーマルモーター（両軸）', 15000, 3.6, 2, 'ミッドシップのキット付属'),
    motor('トルクチューン2 PROモーター', 18000, 7.2, 2, '両軸のトルク型'),
    motor('レブチューン2 PROモーター', 19100, 5.4, 2, '両軸の回転型'),
    motor('アトミックチューン2 PROモーター', 17900, 6.6, 2, '両軸のバランス型', '12,300〜14,500'),
    motor('ハイパーダッシュPROモーター', 25600, 6.6, 2, '両軸のダッシュ系'),
    motor('マッハダッシュPROモーター', 29000, 6.8, 2, '両軸のハイパワー'),

    // ギヤ（片軸シャーシ用）
    gear('超速ギヤ（3.5:1）', 3.5, 1, '最高速重視'),
    gear('ハイスピードEXギヤ（3.7:1）', 3.7, 1, '速度と加速のバランス'),
    gear('ハイスピードギヤ（4:1）', 4.0, 1, '加速寄り'),
    gear('標準ギヤ（4.2:1）', 4.2, 1, 'キット付属'),
    gear('パワーギヤ（5:1）', 5.0, 1, 'トルク重視。登り・重いマシン向け'),
    // ギヤ（両軸シャーシ用）
    gear('超速ギヤ（両軸用・3.5:1）', 3.5, 2, '最高速重視'),
    gear('ハイスピードEXギヤ（両軸用・3.7:1）', 3.7, 2, '速度と加速のバランス'),
    gear('ハイスピードギヤ（両軸用・4:1）', 4.0, 2, '加速寄り'),

    // タイヤ
    tire('大径ローハイトタイヤ（ハード）', 18, 31, 9, 0.8, 100, '大径で最高速が伸びる。重く重心が高い'),
    tire('大径ローフリクションタイヤ', 18, 31, 9, 0.6, 85, '大径・低摩擦。よく転がるが空転しやすい'),
    tire('ローハイトタイヤ（ハード）', 14, 26, 8.5, 0.8, 100, '中径の定番'),
    tire('ローハイトタイヤ（スーパーハード）', 14, 26, 8.5, 0.65, 92, '跳ねにくく転がりが軽い'),
    tire('ローハイトタイヤ（ソフト）', 14, 26, 8.5, 1.0, 112, 'グリップが高く発進が強い。転がりは重い'),
    tire('ローハイトタイヤ（ローフリクション）', 14, 26, 8.5, 0.55, 82, 'コースとの摩擦が小さく伸びる'),
    tire('小径ナロータイヤ', 11, 24, 8, 0.75, 95, '小径・軽量。加速重視で最高速は控えめ'),
    tire('中空ゴム小径タイヤ', 10, 24, 9, 0.9, 105, '小径・軽量でグリップ高め'),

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
    effect('ブレーキスポンジ（1mm）', 'ブレーキ', 1, 6, -2, REAR_END, 'ゴム', '弱めのブレーキ'),
    effect('ブレーキスポンジ（3mm）', 'ブレーキ', 1.5, 10, -5, REAR_END, 'ゴム', '強めのブレーキ。スピードは落ちやすい'),
    effect('リヤブレーキステー＋スポンジ', 'ブレーキ', 4, 12, -4, REAR_END + 8, 'FRP', 'リヤに張り出すブレーキ'),

    // マスダンパー（安定性＋）
    effect('マスダンパー（ライト・5g）', 'マスダンパー', 5, 6, 0, 105, 'ステンレス', '着地の跳ねを抑える'),
    effect('マスダンパー（ヘビー・10g）', 'マスダンパー', 10, 10, 0, 105, 'ステンレス', 'よく効くが重くなる'),
    effect('フロントマスダンパー（ライト・5g）', 'マスダンパー', 5, 6, 0, FRONT_END + 5, 'ステンレス', '前に付けるマスダンパー。前の跳ねを抑える'),
    effect('サイドマスダンパー', 'マスダンパー', 8, 8, 1, 50, 'ステンレス', '左右に付けて横揺れも抑える'),
    effect('ボールリンクマスダンパー', 'マスダンパー', 12, 14, 1, 100, 'ステンレス', '動きが大きく制振効果が高い'),

    // ボディ（空気抵抗）
    p('標準ボディ', 'ボディ', 14, { kind: 'body', dragPct: 100, stabilityPt: 0 }, 'プラ', `キット付属。${MEMO}`),
    p('クリヤーボディ（ポリカ）', 'ボディ', 6, { kind: 'body', dragPct: 100, stabilityPt: 0 }, 'プラ', `軽量。${MEMO}`),
    p('肉抜きボディ', 'ボディ', 9, { kind: 'body', dragPct: 108, stabilityPt: 0 }, 'プラ', `軽いが空気抵抗はやや増える。${MEMO}`),
    p('ウイング付きボディ', 'ボディ', 16, { kind: 'body', dragPct: 118, stabilityPt: 4 }, 'プラ', `ダウンフォースで安定するが抵抗が大きい。${MEMO}`),

    // その他
    effect('フロントスライドダンパー', 'その他', 6, 6, 6, FRONT_END, 'FRP', '壁への当たりをいなしてコーナーを抜けやすくする'),
    effect('リヤスライドダンパー', 'その他', 7, 6, 5, REAR_END, 'FRP', '同上（リヤ）'),
    effect('スタビポール（ゴムリング付）', 'その他', 1.5, 4, -2, FRONT_END, 'プラ', 'コースアウト防止。壁に当たると減速'),
    effect('フロントアンダーガード', 'その他', 2, 2, 0, FRONT_END + 5, 'プラ', '着地時の引っかかり防止'),
  ];
  for (const part of list) part.unitPrice = PRICES[part.name] ?? null;
  return list;
}

/**
 * 目安の価格（円・税込）。ローラーは1個あたり。
 * チューン系モーター（462円）・ハイパーダッシュ3（506円）・アトミックチューン2 PRO（462円）はタミヤ公式の製品ページの価格、それ以外は目安。
 */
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
  トルクチューン2モーター: 462,
  レブチューン2モーター: 462,
  アトミックチューン2モーター: 462,
  ライトダッシュモーター: 550,
  ハイパーダッシュ3モーター: 506,
  パワーダッシュモーター: 605,
  スプリントダッシュモーター: 605,
  '超速ギヤ（3.5:1）': 330,
  'ハイスピードEXギヤ（3.7:1）': 330,
  'ハイスピードギヤ（4:1）': 330,
  '標準ギヤ（4.2:1）': 220,
  'パワーギヤ（5:1）': 330,
  '超速ギヤ（両軸用・3.5:1）': 330,
  'ハイスピードEXギヤ（両軸用・3.7:1）': 330,
  'ハイスピードギヤ（両軸用・4:1）': 330,
  'ノーマルモーター（両軸）': 330,
  'トルクチューン2 PROモーター': 462,
  'レブチューン2 PROモーター': 462,
  'アトミックチューン2 PROモーター': 462,
  'ハイパーダッシュPROモーター': 506,
  'マッハダッシュPROモーター': 660,
  'フロントマスダンパー（ライト・5g）': 440,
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

/** タミヤの公認競技会規則を参考にした初期値。規則は改定されることがあるので大会前に公式で確認すること */
export function defaultRegulationSet(motorNames: string[], name = '公認競技会規則'): RegulationSet {
  return {
    id: newId(),
    name,
    limits: {
      lengthMm: { min: null, max: 165 },
      widthMm: { min: null, max: 105 },
      heightMm: { min: null, max: 70 },
      groundClearanceMm: { min: 1, max: null },
      weightG: { min: 90, max: null },
      rollerCount: { min: null, max: null },
      tireDiameterMm: { min: 22, max: 35 },
      tireWidthMm: { min: 8, max: 26 },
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
    ...emptySlots(),
    chassis: id('ARシャーシ'),
    motor: id('トルクチューン2モーター'),
    gear: id('標準ギヤ（4.2:1）'),
    tire: id('ローハイトタイヤ（ハード）'),
    battery: id('アルカリ電池（2本）'),
    frontStays: list('標準フロントステー'),
    rearStays: list('標準リヤステー'),
    ...rollersFromList('front', list('13mmプラローラー')),
    ...rollersFromList('rear', list('13mmプラローラー')),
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
      // 標準ステーの上に FRP を重ねる（よくある補強）
      frontStays: list('標準フロントステー', 'FRPワイドステー'),
      rearStays: list('標準リヤステー', 'FRPワイドステー'),
      frontRollerLower: id('19mmアルミベアリングローラー'),
      rearRollerLower: id('19mmアルミベアリングローラー'),
      rearRollerUpper: id('19mmアルミベアリングローラー'),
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
    course: cloneCourse(DEFAULT_COURSE),
    knowledgeNotes: [],
  };
}
