export type ID = string;

// ---------- パーツ ----------
export const PART_CATEGORIES = [
  'シャーシ',
  'モーター',
  'ギア',
  'タイヤ',
  '電池',
  'ローラー',
  'ステー',
  'ベアリング',
  'ブレーキ',
  'マスダンパー',
  'ボディ',
  'その他',
] as const;
export type PartCategory = (typeof PART_CATEGORIES)[number];

export const PART_MATERIALS = ['FRP', 'カーボン', 'アルミ', 'プラ', 'ステンレス', 'ゴム', 'その他'] as const;
export type PartMaterial = (typeof PART_MATERIALS)[number] | '';

/** カテゴリごとのスペック（シミュレーションへの効果）。数値は未入力なら null */
export type PartSpec =
  | {
      kind: 'chassis';
      lengthMm: number | null;
      heightMm: number | null;
      groundClearanceMm: number | null;
      /** 駆動効率(%)。モーターの力のうちタイヤに伝わる割合 */
      efficiencyPct: number | null;
      /** 安定性への補正(pt)。重心・モーター位置などの違い */
      stabilityPt: number | null;
      /** モーターの前後位置（前軸 0 〜 後軸 100）。リヤモーター ≒ 95、ミッドシップ ≒ 50 */
      motorPosPct: number | null;
      /** ホイールベース（前軸〜後軸の距離, mm） */
      wheelbaseMm: number | null;
      /** シャーシ本体の幅(mm)。タイヤ・ステーを除く */
      widthMm: number | null;
      /** 電池の前後位置（前軸 0 〜 後軸 100） */
      batteryPosPct: number | null;
      /** 電池の中心の高さ(mm)。低いほど低重心 */
      batteryHeightMm: number | null;
      /** 前後のトレッド（左右のタイヤの中心間隔, mm） */
      treadFrontMm: number | null;
      treadRearMm: number | null;
      /** キット標準のギヤ比 */
      kitGearRatio: number | null;
    }
  | {
      kind: 'motor';
      rpm: number | null;
      stallTorqueMNm: number | null;
      /** 1 = 片軸（リヤ・フロントモーターのシャーシ用）、2 = 両軸（ミッドシップ用） */
      shafts: number | null;
    }
  | { kind: 'gear'; ratio: number | null; /** 1 = 片軸シャーシ用、2 = 両軸（ミッドシップ）用 */ shafts: number | null }
  | {
      kind: 'tire';
      diameterMm: number | null;
      /** グリップ（摩擦係数 μ）。発進時に空転しない上限 */
      grip: number | null;
      /** 転がり抵抗(%)。標準 = 100 */
      rollingPct: number | null;
      /** タイヤ幅(mm) */
      widthMm: number | null;
    }
  | { kind: 'battery'; voltage: number | null }
  | {
      kind: 'roller';
      diameterMm: number | null;
      /** コーナーでの摩擦(%)。プラローラー = 100、ベアリング入りは小さい */
      frictionPct: number | null;
    }
  | { kind: 'stay'; mountWidthMm: number | null }
  | { kind: 'bearing'; /** 駆動ロスの低減（効率に足す %） */ efficiencyGainPct: number | null }
  | {
      kind: 'body';
      /** 空気抵抗(%)。標準 = 100 */
      dragPct: number | null;
      stabilityPt: number | null;
    }
  | {
      /** ブレーキ・マスダンパー・その他：安定性とコーナーへの効果 */
      kind: 'effect';
      stabilityPt: number | null;
      cornerPt: number | null;
      /** 付ける前後位置（前軸 0 〜 後軸 100。前バンパー ≒ −15、後バンパー ≒ 115）。重心とマスダンパーの効きに反映 */
      posPct: number | null;
    }
  | { kind: 'none' };

export type SpecKind = PartSpec['kind'];

export interface Part {
  id: ID;
  name: string;
  category: PartCategory;
  material: PartMaterial;
  /** 円。未入力は null */
  unitPrice: number | null;
  /** 重量(g)。未入力は null */
  weightG: number | null;
  spec: PartSpec;
  memo: string;
  /** タミヤの品番（ITEM xxxxx）。任意 */
  itemNo: string | null;
  /** アプリ同梱の目安データなら true（編集・削除は可能） */
  builtin: boolean;
  updatedAt: string;
}

// ---------- マシン構成 ----------
export interface BuildSlots {
  chassis: ID | null;
  motor: ID | null;
  gear: ID | null;
  tire: ID | null;
  battery: ID | null;
  /** 前後のステー。標準ステーの上にカーボン・FRPプレートを重ねるなど、複数付けられる */
  frontStays: ID[];
  rearStays: ID[];
  /** ローラー（左右1組で1つ）。段ごとに別のローラーを付けられる */
  frontRollerUpper: ID | null;
  frontRollerMiddle: ID | null;
  frontRollerLower: ID | null;
  rearRollerUpper: ID | null;
  rearRollerMiddle: ID | null;
  rearRollerLower: ID | null;
  /** マスダンパー・ブレーキ・ボディ・ベアリングなど */
  others: ID[];
}

export type RollerSide = 'front' | 'rear';
export type RollerTier = 'Upper' | 'Middle' | 'Lower';
export type RollerSlotKey = `${RollerSide}Roller${RollerTier}`;
export type SingleSlotKey = 'chassis' | 'motor' | 'gear' | 'tire' | 'battery' | RollerSlotKey;
export type MultiSlotKey = 'frontStays' | 'rearStays' | 'others';

export interface DimensionOverrides {
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  groundClearanceMm: number | null;
}

export interface MachineBuild {
  id: ID;
  name: string;
  slots: BuildSlots;
  /** ネジ・スペーサーなど個別に登録しない分の重量(g) */
  extraWeightG: number;
  /** 実測値での上書き。null なら自動計算 */
  overrides: DimensionOverrides;
  memo: string;
}

// ---------- レギュレーション ----------
export interface NumericLimit {
  min: number | null;
  max: number | null;
}

export const NUMERIC_SPEC_KEYS = [
  'lengthMm',
  'widthMm',
  'heightMm',
  'groundClearanceMm',
  'weightG',
  'rollerCount',
  'tireDiameterMm',
  'tireWidthMm',
] as const;
export type NumericSpecKey = (typeof NUMERIC_SPEC_KEYS)[number];

export interface RegulationSet {
  id: ID;
  name: string;
  limits: Record<NumericSpecKey, NumericLimit>;
  allowedMotors: string[];
  allowedBatteries: string[];
}

/** チェック対象の諸元。数値は未確定なら null */
export interface MachineSpec {
  values: Record<NumericSpecKey, number | null>;
  motor: string;
  battery: string;
  /** シャーシに付かないパーツ（片軸・両軸の違いなど） */
  fitIssues: string[];
}

export type CheckStatus = 'ok' | 'ng' | 'unset';

export interface CheckItemResult {
  key: NumericSpecKey | 'motor' | 'battery' | 'fit';
  label: string;
  status: CheckStatus;
  value?: string;
  reason?: string;
  /** 超過量（上限超過は正、下限不足は負） */
  excess?: number;
  unit?: string;
}

// ---------- 回転数計測 ----------
export interface RpmMeasurement {
  id: ID;
  /** 計測したモーター（パーツ）。未指定可 */
  partId: ID | null;
  label: string;
  frequencyHz: number;
  multiplier: number;
  rpm: number;
  measuredAt: string;
  memo: string;
}

export interface RpmSettings {
  /** 1回転あたりに音の周期が何回あるか（周波数 ÷ 倍率 × 60 = 回転数） */
  multiplier: number;
  /** 計測時間（秒） */
  durationSec: number;
}

// ---------- コース ----------
export interface Course {
  name: string;
  /** 1周の長さ (m)。1レーン分 */
  lengthM: number;
  /** レーン数。レースでは全レーンを1周ずつ走る（5レーンなら5周） */
  laneCount: number;
  /** 直線の割合 (%) */
  straightPct: number;
  /** コーナーの数（直線とコーナーが交互に並ぶとみなす） */
  cornerCount: number;
  /** ジャンプ（ドラゴンバックなど）の数 */
  jumpCount: number;
  /** ジャンプ台の角度 (度) */
  jumpAngleDeg: number;
  /** レイアウト（セクションの種類と数）。コース対策の提案に使う */
  sections: CourseSection[];
}

/** コースのセクションの種類（logic/sections.ts の一覧） */
export type SectionId =
  | 'dragonBack'
  | 'jump'
  | 'steepSlope'
  | 'slope'
  | 'laneChange'
  | 'bank'
  | 'wave'
  | 'rocking'
  | 'rolling'
  | 'longStraight'
  | 'technical';

export interface CourseSection {
  type: SectionId;
  count: number;
}

// ---------- 知識プール ----------
export interface KnowledgeSource {
  label: string;
  url: string;
}

/** コースがマシンに求めること（logic/sections.ts） */
export type Demand = 'brake' | 'landing' | 'hold' | 'corner' | 'topSpeed' | 'accel';

/** セッティングの知識（症状 → 対策）。builtin はアプリ同梱、それ以外は自分で書いたメモ */
export interface KnowledgeNote {
  id: ID;
  title: string;
  /** 関係するセクション。空なら全般 */
  sections: SectionId[];
  /** 関係する「求めること」（同梱の知識のみ） */
  demands?: Demand[];
  body: string;
  sources: KnowledgeSource[];
  builtin: boolean;
}

// ---------- 永続化 ----------
export const SCHEMA_VERSION = 5 as const;

export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION;
  parts: Part[];
  builds: MachineBuild[];
  /** 試作画面で編集中の構成 */
  editingBuildId: ID;
  /** 比較の基準にする構成（null なら比較しない） */
  baseBuildId: ID | null;
  regulationSets: RegulationSet[];
  activeRegulationSetId: ID;
  rpmMeasurements: RpmMeasurement[];
  rpmSettings: RpmSettings;
  /** 1周タイム・危険度の計算に使うコース */
  course: Course;
  /** 自分で書いたセッティングのメモ（知識プールに加わる） */
  knowledgeNotes: KnowledgeNote[];
}
