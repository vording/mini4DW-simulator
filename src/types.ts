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

/** カテゴリごとのスペック。数値は未入力なら null */
export type PartSpec =
  | { kind: 'chassis'; lengthMm: number | null; heightMm: number | null; groundClearanceMm: number | null }
  | { kind: 'motor'; rpm: number | null; stallTorqueMNm: number | null }
  | { kind: 'gear'; ratio: number | null }
  | { kind: 'tire'; diameterMm: number | null }
  | { kind: 'battery'; voltage: number | null }
  | { kind: 'roller'; diameterMm: number | null }
  | { kind: 'stay'; mountWidthMm: number | null }
  | { kind: 'none' };

export type SpecKind = PartSpec['kind'];

export interface Part {
  id: ID;
  name: string;
  category: PartCategory;
  material: PartMaterial;
  /** 所持数。0 なら「持ってない」 */
  ownedQty: number;
  /** 円。未入力は null */
  unitPrice: number | null;
  /** 重量(g)。未入力は null */
  weightG: number | null;
  spec: PartSpec;
  memo: string;
  /** タミヤの品番（ITEM xxxxx）。自作・目安データは null */
  itemNo: string | null;
  /** アプリ同梱のデータ（タミヤ製品カタログ・キット付属品の目安）なら true。編集・削除は可能 */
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
  frontStay: ID | null;
  rearStay: ID | null;
  /** 左右1組で1要素。段数ぶん並ぶ */
  frontRollers: ID[];
  rearRollers: ID[];
  /** マスダンパー・ブレーキ・ボディ・ベアリングなど */
  others: ID[];
}

export type SingleSlotKey = 'chassis' | 'motor' | 'gear' | 'tire' | 'battery' | 'frontStay' | 'rearStay';
export type MultiSlotKey = 'frontRollers' | 'rearRollers' | 'others';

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
}

export type CheckStatus = 'ok' | 'ng' | 'unset';

export interface CheckItemResult {
  key: NumericSpecKey | 'motor' | 'battery';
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

// ---------- 永続化 ----------
export const SCHEMA_VERSION = 3 as const;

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
}
