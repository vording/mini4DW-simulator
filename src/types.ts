export type ID = string;

// ---------- 機能1：速度計算 ----------
export interface MotorPreset {
  id: ID;
  name: string;
  rpm: number;
}

export interface GearRatioPreset {
  id: ID;
  ratio: number;
}

/** 比較用の1パターン。数値欄は入力中の文字列をそのまま保持する（空欄・エラー表示のため） */
export interface SpeedCondition {
  id: ID;
  label: string;
  motorId: ID | null;
  rpm: string;
  gearRatio: string;
  tireDiameterMm: string;
}

export interface SpeedResult {
  kmh: number;
  ms: number;
}

// ---------- 機能2：レギュレーション ----------
/** null は「制限なし」 */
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

/** 入力中の機体諸元。数値は入力文字列のまま保持する */
export interface MachineSpec {
  values: Record<NumericSpecKey, string>;
  motor: string;
  battery: string;
}

export type CheckStatus = 'ok' | 'ng' | 'unset' | 'invalid';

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

// ---------- 機能3：パーツ在庫 ----------
export const PART_CATEGORIES = [
  'ローラー',
  'ステー',
  'ギア',
  'モーター',
  '電池',
  'ベアリング',
  'ブレーキ',
  'マスダンパー',
  'ボディ',
  'その他',
] as const;
export type PartCategory = (typeof PART_CATEGORIES)[number];

export const PART_MATERIALS = ['FRP', 'カーボン', 'アルミ', 'プラ', 'ステンレス', 'ゴム', 'その他'] as const;
export type PartMaterial = (typeof PART_MATERIALS)[number] | '';

/** owned = 所持 / toBuy = 買う */
export type PartStatus = 'owned' | 'toBuy';
export const PART_STATUS_LABEL: Record<PartStatus, string> = {
  owned: '所持',
  toBuy: '買う',
};

export interface Part {
  id: ID;
  name: string;
  category: PartCategory;
  material: PartMaterial;
  /** 所持なら所持数、買うなら購入予定数。0以上の整数 */
  quantity: number;
  /** 円。未入力は null */
  unitPrice: number | null;
  memo: string;
  status: PartStatus;
  updatedAt: string;
}

// ---------- 永続化 ----------
export const SCHEMA_VERSION = 1 as const;

export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION;
  motors: MotorPreset[];
  gearRatios: GearRatioPreset[];
  speedConditions: SpeedCondition[];
  regulationSets: RegulationSet[];
  activeRegulationSetId: ID;
  machineSpec: MachineSpec;
  parts: Part[];
}
