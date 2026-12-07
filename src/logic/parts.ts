import type { BuildSlots, MultiSlotKey, Part, PartCategory, PartSpec, RollerSide, RollerSlotKey, RollerTier, SingleSlotKey, SpecKind } from '../types';

export const SPEC_KIND_BY_CATEGORY: Record<PartCategory, SpecKind> = {
  シャーシ: 'chassis',
  モーター: 'motor',
  ギア: 'gear',
  タイヤ: 'tire',
  電池: 'battery',
  ローラー: 'roller',
  ステー: 'stay',
  ベアリング: 'bearing',
  ブレーキ: 'effect',
  マスダンパー: 'effect',
  ボディ: 'body',
  その他: 'effect',
};

export function emptySpec(kind: SpecKind): PartSpec {
  switch (kind) {
    case 'chassis':
      return { kind, lengthMm: null, heightMm: null, groundClearanceMm: null, efficiencyPct: null, stabilityPt: null, motorPosPct: null, wheelbaseMm: null, widthMm: null, batteryPosPct: null, batteryHeightMm: null, treadFrontMm: null, treadRearMm: null, kitGearRatio: null };
    case 'motor':
      return { kind, rpm: null, stallTorqueMNm: null, shafts: null };
    case 'gear':
      return { kind, ratio: null, shafts: null };
    case 'tire':
      return { kind, diameterMm: null, grip: null, rollingPct: null, widthMm: null };
    case 'roller':
      return { kind, diameterMm: null, frictionPct: null };
    case 'battery':
      return { kind, voltage: null };
    case 'stay':
      return { kind, mountWidthMm: null };
    case 'bearing':
      return { kind, efficiencyGainPct: null };
    case 'body':
      return { kind, dragPct: null, stabilityPt: null };
    case 'effect':
      return { kind, stabilityPt: null, cornerPt: null, posPct: null };
    case 'none':
      return { kind };
  }
}

export function specForCategory(category: PartCategory): PartSpec {
  return emptySpec(SPEC_KIND_BY_CATEGORY[category]);
}

/** スペックの各項目の表示情報（フォームと一覧で共通） */
export interface SpecFieldMeta {
  key: string;
  label: string;
  unit: string;
  integer?: boolean;
  exclusiveMin?: boolean;
  /** マイナスの値も入力できる */
  allowNegative?: boolean;
  /** 上限（指定がなければマイナス可の項目は 100、それ以外はなし） */
  max?: number;
  /** 一覧での表示（指定がなければ数値＋単位） */
  format?: (v: number) => string;
  hint?: string;
}

const SHAFTS_FIELD: SpecFieldMeta = {
  key: 'shafts',
  label: '軸',
  unit: '',
  integer: true,
  exclusiveMin: true,
  max: 2,
  format: (v) => (v === 2 ? '両軸' : '片軸'),
  hint: '1＝片軸（リヤ・フロントモーターのシャーシ用）、2＝両軸（ミッドシップ用）',
};

export const SPEC_FIELDS: Record<SpecKind, SpecFieldMeta[]> = {
  chassis: [
    { key: 'lengthMm', label: '全長', unit: 'mm', exclusiveMin: true, hint: 'ステー・ローラーを除いた長さ' },
    { key: 'heightMm', label: '全高', unit: 'mm', exclusiveMin: true },
    { key: 'groundClearanceMm', label: '最低地上高', unit: 'mm' },
    { key: 'efficiencyPct', label: '駆動効率', unit: '%', exclusiveMin: true, hint: 'モーターの力がタイヤに伝わる割合（標準 70%）' },
    { key: 'stabilityPt', label: '安定性補正', unit: 'pt', allowNegative: true, hint: '重心の低さ・モーター位置などによる補正' },
    { key: 'motorPosPct', label: 'モーター位置', unit: '%', hint: '前軸 0 〜 後軸 100（リヤ 95・ミッド 50・フロント 5）' },
    { key: 'wheelbaseMm', label: 'ホイールベース', unit: 'mm', exclusiveMin: true, hint: '前軸〜後軸の距離。図と重心に反映' },
    { key: 'widthMm', label: 'シャーシ幅', unit: 'mm', exclusiveMin: true, hint: 'タイヤ・ステーを除いた本体の幅（図に反映）' },
    { key: 'batteryPosPct', label: '電池の位置', unit: '%', hint: '前軸 0 〜 後軸 100（重心に反映）' },
    { key: 'batteryHeightMm', label: '電池の高さ', unit: 'mm', hint: '地面から電池の中心まで（低いほど低重心）' },
    { key: 'treadFrontMm', label: 'トレッド（前）', unit: 'mm', exclusiveMin: true, hint: '左右のタイヤの中心間隔（図に反映）' },
    { key: 'treadRearMm', label: 'トレッド（後）', unit: 'mm', exclusiveMin: true },
    { key: 'kitGearRatio', label: '標準ギヤ比', unit: ': 1', exclusiveMin: true, hint: 'キットに付いているギヤ比（参考）' },
  ],
  motor: [
    { key: 'rpm', label: '回転数', unit: 'rpm', integer: true, exclusiveMin: true, hint: '電圧3Vでの無負荷回転数の目安。公式の回転数は負荷時の値で、これより低い' },
    { key: 'stallTorqueMNm', label: '最大トルク', unit: 'mN·m', exclusiveMin: true, hint: '停止時（ストール）のトルク' },
    SHAFTS_FIELD,
  ],
  gear: [
    { key: 'ratio', label: 'ギア比', unit: ': 1', exclusiveMin: true },
    { ...SHAFTS_FIELD, hint: '1＝片軸シャーシ用、2＝両軸（ミッドシップ）シャーシ用' },
  ],
  tire: [
    { key: 'diameterMm', label: '直径', unit: 'mm', exclusiveMin: true },
    { key: 'grip', label: 'グリップ', unit: 'μ', exclusiveMin: true, hint: '大きいほど発進で空転しにくい（ハード 0.8 前後）' },
    { key: 'rollingPct', label: '転がり抵抗', unit: '%', exclusiveMin: true, hint: '標準 100。小さいほど伸びる' },
    { key: 'widthMm', label: '幅', unit: 'mm', exclusiveMin: true, hint: '公式規則は外径 22〜35mm・幅 8〜26mm' },
  ],
  battery: [{ key: 'voltage', label: '実効電圧（2本）', unit: 'V', exclusiveMin: true, hint: '走行中（負荷時）の電圧の目安' }],
  roller: [
    { key: 'diameterMm', label: '直径', unit: 'mm', exclusiveMin: true },
    { key: 'frictionPct', label: '摩擦', unit: '%', exclusiveMin: true, hint: 'プラローラー 100。ベアリング入りは小さい' },
  ],
  stay: [{ key: 'mountWidthMm', label: 'ローラー取付幅', unit: 'mm', exclusiveMin: true, hint: '左右のローラー軸の間隔' }],
  bearing: [{ key: 'efficiencyGainPct', label: '駆動効率アップ', unit: '%', hint: 'シャーシの駆動効率に足される' }],
  body: [
    { key: 'dragPct', label: '空気抵抗', unit: '%', exclusiveMin: true, hint: '標準 100' },
    { key: 'stabilityPt', label: '安定性', unit: 'pt', allowNegative: true },
  ],
  effect: [
    { key: 'stabilityPt', label: '安定性', unit: 'pt', allowNegative: true, hint: 'ジャンプ・着地の安定' },
    { key: 'cornerPt', label: 'コーナー', unit: 'pt', allowNegative: true, hint: 'コーナーの抜けやすさ（ブレーキはマイナス）' },
    {
      key: 'posPct',
      label: '付ける位置',
      unit: '%',
      allowNegative: true,
      max: 140,
      hint: '前軸 0 〜 後軸 100（前バンパー −15・後バンパー 115）。マスダンパーは前後の端ほどよく効く',
    },
  ],
  none: [],
};

export function specValue(spec: PartSpec, key: string): number | null {
  const v = (spec as unknown as Record<string, unknown>)[key];
  return typeof v === 'number' ? v : null;
}

/** 一覧表示用のスペック要約 */
export function specSummary(part: Part): string {
  const parts = SPEC_FIELDS[part.spec.kind]
    .map((f) => {
      const v = specValue(part.spec, f.key);
      if (v === null) return null;
      if (f.format) return f.format(v);
      const num = `${f.allowNegative && v > 0 ? '+' : ''}${v.toLocaleString('ja-JP')}`;
      return `${f.label} ${num}${f.unit === ': 1' ? ':1' : f.unit}`;
    })
    .filter((s): s is string => s !== null);
  if (part.weightG !== null) parts.unshift(`${part.weightG}g`);
  return parts.join(' / ');
}

/** フォーム入力用の数値チェック条件 */
export function specFieldOptions(f: SpecFieldMeta) {
  return { integer: f.integer, exclusiveMin: f.exclusiveMin, min: f.allowNegative ? -100 : 0, max: f.max ?? (f.allowNegative ? 100 : undefined) };
}

// ---------- スロット ----------
export const SINGLE_SLOTS: { key: SingleSlotKey; label: string; category: PartCategory }[] = [
  { key: 'chassis', label: 'シャーシ', category: 'シャーシ' },
  { key: 'motor', label: 'モーター', category: 'モーター' },
  { key: 'gear', label: 'ギア', category: 'ギア' },
  { key: 'tire', label: 'タイヤ', category: 'タイヤ' },
  { key: 'battery', label: '電池', category: '電池' },
];

// ---------- ローラー（段ごとのスロット） ----------
/** 表示順（上から） */
export const ROLLER_TIERS: RollerTier[] = ['Upper', 'Middle', 'Lower'];
export const TIER_LABEL: Record<RollerTier, string> = { Upper: '上段', Middle: '中段', Lower: '下段' };
export const SIDE_LABEL: Record<RollerSide, string> = { front: 'フロント', rear: 'リヤ' };
/** ローラーの中心の高さ(mm)の目安 */
export const TIER_HEIGHT_MM: Record<RollerTier, number> = { Lower: 8, Middle: 20, Upper: 32 };

export const rollerKey = (side: RollerSide, tier: RollerTier): RollerSlotKey => `${side}Roller${tier}`;

export const ROLLER_SLOTS: { key: RollerSlotKey; side: RollerSide; tier: RollerTier; label: string }[] = (['front', 'rear'] as const).flatMap(
  (side) => ROLLER_TIERS.map((tier) => ({ key: rollerKey(side, tier), side, tier, label: `${SIDE_LABEL[side]}ローラー ${TIER_LABEL[tier]}` })),
);

export function isRollerSlot(key: string): key is RollerSlotKey {
  return ROLLER_SLOTS.some((r) => r.key === key);
}

/** 片側に付いているローラー（下段から順） */
export function sideRollers(slots: BuildSlots, side: RollerSide): { tier: RollerTier; id: string }[] {
  return (['Lower', 'Middle', 'Upper'] as const)
    .map((tier) => ({ tier, id: slots[rollerKey(side, tier)] }))
    .filter((r): r is { tier: RollerTier; id: string } => r.id !== null);
}
export const rollerIds = (slots: BuildSlots, side: RollerSide): string[] => sideRollers(slots, side).map((r) => r.id);

/** 旧形式（下の段から順に並んだ配列）を段ごとのスロットにする。1段 = 下段、2段 = 下段・上段、3段 = 下・中・上 */
export function rollersFromList(side: RollerSide, ids: (string | null)[]): Partial<BuildSlots> {
  const list = ids.filter((x): x is string => !!x).slice(0, 3);
  const tiers: RollerTier[] = list.length === 3 ? ['Lower', 'Middle', 'Upper'] : ['Lower', 'Upper'];
  const out: Partial<Record<RollerSlotKey, string | null>> = {};
  for (const t of ROLLER_TIERS) out[rollerKey(side, t)] = null;
  list.forEach((id, i) => (out[rollerKey(side, tiers[i])] = id));
  return out;
}

export const MULTI_SLOTS: { key: MultiSlotKey; label: string }[] = [
  { key: 'frontStays', label: 'フロントステー' },
  { key: 'rearStays', label: 'リヤステー' },
  { key: 'others', label: 'その他のパーツ' },
];

/** あるパーツを装着できるスロットの候補 */
export function slotsForCategory(category: PartCategory): (SingleSlotKey | MultiSlotKey)[] {
  switch (category) {
    case 'ステー':
      return ['frontStays', 'rearStays'];
    case 'ローラー':
      return ROLLER_SLOTS.map((r) => r.key);
    default: {
      const single = SINGLE_SLOTS.find((s) => s.category === category);
      return single ? [single.key] : ['others'];
    }
  }
}

export function slotLabel(key: SingleSlotKey | MultiSlotKey): string {
  return (SINGLE_SLOTS.find((s) => s.key === key) ?? ROLLER_SLOTS.find((s) => s.key === key) ?? MULTI_SLOTS.find((s) => s.key === key))!.label;
}

/** 装着しているパーツIDの一覧（重複あり） */
export function equippedIds(slots: BuildSlots): string[] {
  const ids: string[] = [];
  for (const s of SINGLE_SLOTS) {
    const id = slots[s.key];
    if (id) ids.push(id);
  }
  ids.push(...slots.frontStays, ...slots.rearStays);
  // ローラーは左右1組なので2個ずつ
  for (const r of ROLLER_SLOTS) {
    const id = slots[r.key];
    if (id) ids.push(id, id);
  }
  ids.push(...slots.others);
  return ids;
}

/** パーツを削除したときに構成から外す */
export function removePartFromSlots(slots: BuildSlots, partId: string): BuildSlots {
  const next = { ...slots };
  for (const s of SINGLE_SLOTS) if (next[s.key] === partId) next[s.key] = null;
  next.frontStays = slots.frontStays.filter((id) => id !== partId);
  next.rearStays = slots.rearStays.filter((id) => id !== partId);
  for (const r of ROLLER_SLOTS) if (next[r.key] === partId) next[r.key] = null;
  next.others = slots.others.filter((id) => id !== partId);
  return next;
}

export function emptySlots(): BuildSlots {
  return {
    chassis: null,
    motor: null,
    gear: null,
    tire: null,
    battery: null,
    frontStays: [],
    rearStays: [],
    frontRollerUpper: null,
    frontRollerMiddle: null,
    frontRollerLower: null,
    rearRollerUpper: null,
    rearRollerMiddle: null,
    rearRollerLower: null,
    others: [],
  };
}

/** ステーを重ねられる枚数 */
export const MAX_STAY_STACK = 3;

export function isMultiSlot(key: SingleSlotKey | MultiSlotKey): key is MultiSlotKey {
  return key === 'frontStays' || key === 'rearStays' || key === 'others';
}

/** パーツを装着する。単体スロット（ローラーの各段も）は置き換え、ステー・その他は追加（ステーは上限まで） */
export function equipPart(slots: BuildSlots, key: SingleSlotKey | MultiSlotKey, partId: string): BuildSlots {
  if (!isMultiSlot(key)) return { ...slots, [key]: partId };
  const list = slots[key];
  // 同じステーを同じ側に2枚重ねることはしない
  if ((key === 'frontStays' || key === 'rearStays') && (list.length >= MAX_STAY_STACK || list.includes(partId))) return slots;
  return { ...slots, [key]: [...list, partId] };
}

/** 装着を外す。複数スロットは index 番目を外す */
export function unequip(slots: BuildSlots, key: SingleSlotKey | MultiSlotKey, index = 0): BuildSlots {
  if (!isMultiSlot(key)) return { ...slots, [key]: null };
  return { ...slots, [key]: slots[key].filter((_, i) => i !== index) };
}

/** そのパーツが何個装着されているか（ローラーは左右で2個） */
export function equippedCount(slots: BuildSlots, partId: string): number {
  return equippedIds(slots).filter((id) => id === partId).length;
}
