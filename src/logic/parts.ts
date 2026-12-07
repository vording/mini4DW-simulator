import type { BuildSlots, MultiSlotKey, Part, PartCategory, PartSpec, SingleSlotKey, SpecKind } from '../types';

export const SPEC_KIND_BY_CATEGORY: Record<PartCategory, SpecKind> = {
  シャーシ: 'chassis',
  モーター: 'motor',
  ギア: 'gear',
  タイヤ: 'tire',
  電池: 'battery',
  ローラー: 'roller',
  ステー: 'stay',
  ベアリング: 'none',
  ブレーキ: 'none',
  マスダンパー: 'none',
  ボディ: 'none',
  その他: 'none',
};

export function emptySpec(kind: SpecKind): PartSpec {
  switch (kind) {
    case 'chassis':
      return { kind, lengthMm: null, heightMm: null, groundClearanceMm: null };
    case 'motor':
      return { kind, rpm: null, stallTorqueMNm: null };
    case 'gear':
      return { kind, ratio: null };
    case 'tire':
    case 'roller':
      return { kind, diameterMm: null };
    case 'battery':
      return { kind, voltage: null };
    case 'stay':
      return { kind, mountWidthMm: null };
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
  hint?: string;
}

export const SPEC_FIELDS: Record<SpecKind, SpecFieldMeta[]> = {
  chassis: [
    { key: 'lengthMm', label: '全長', unit: 'mm', exclusiveMin: true, hint: 'ステー・ローラーを除いた長さ' },
    { key: 'heightMm', label: '全高', unit: 'mm', exclusiveMin: true },
    { key: 'groundClearanceMm', label: '最低地上高', unit: 'mm' },
  ],
  motor: [
    { key: 'rpm', label: '回転数', unit: 'rpm', integer: true, exclusiveMin: true, hint: '電圧3Vでの無負荷回転数' },
    { key: 'stallTorqueMNm', label: '最大トルク', unit: 'mN·m', exclusiveMin: true, hint: '停止時（ストール）のトルク' },
  ],
  gear: [{ key: 'ratio', label: 'ギア比', unit: ': 1', exclusiveMin: true }],
  tire: [{ key: 'diameterMm', label: '直径', unit: 'mm', exclusiveMin: true }],
  battery: [{ key: 'voltage', label: '実効電圧（2本）', unit: 'V', exclusiveMin: true, hint: '走行中（負荷時）の電圧の目安' }],
  roller: [{ key: 'diameterMm', label: '直径', unit: 'mm', exclusiveMin: true }],
  stay: [{ key: 'mountWidthMm', label: 'ローラー取付幅', unit: 'mm', exclusiveMin: true, hint: '左右のローラー軸の間隔' }],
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
      return v === null ? null : `${f.label} ${v.toLocaleString('ja-JP')}${f.unit === ': 1' ? ':1' : f.unit}`;
    })
    .filter((s): s is string => s !== null);
  if (part.weightG !== null) parts.unshift(`${part.weightG}g`);
  return parts.join(' / ');
}

export const isOwned = (p: Part) => p.ownedQty > 0;

// ---------- スロット ----------
export const SINGLE_SLOTS: { key: SingleSlotKey; label: string; category: PartCategory }[] = [
  { key: 'chassis', label: 'シャーシ', category: 'シャーシ' },
  { key: 'motor', label: 'モーター', category: 'モーター' },
  { key: 'gear', label: 'ギア', category: 'ギア' },
  { key: 'tire', label: 'タイヤ', category: 'タイヤ' },
  { key: 'battery', label: '電池', category: '電池' },
  { key: 'frontStay', label: 'フロントステー', category: 'ステー' },
  { key: 'rearStay', label: 'リヤステー', category: 'ステー' },
];

export const MULTI_SLOTS: { key: MultiSlotKey; label: string }[] = [
  { key: 'frontRollers', label: 'フロントローラー' },
  { key: 'rearRollers', label: 'リヤローラー' },
  { key: 'others', label: 'その他のパーツ' },
];

/** あるパーツを装着できるスロットの候補 */
export function slotsForCategory(category: PartCategory): (SingleSlotKey | MultiSlotKey)[] {
  switch (category) {
    case 'ステー':
      return ['frontStay', 'rearStay'];
    case 'ローラー':
      return ['frontRollers', 'rearRollers'];
    default: {
      const single = SINGLE_SLOTS.find((s) => s.category === category);
      return single ? [single.key] : ['others'];
    }
  }
}

export function slotLabel(key: SingleSlotKey | MultiSlotKey): string {
  return (SINGLE_SLOTS.find((s) => s.key === key) ?? MULTI_SLOTS.find((s) => s.key === key))!.label;
}

/** 装着しているパーツIDの一覧（重複あり） */
export function equippedIds(slots: BuildSlots): string[] {
  const ids: string[] = [];
  for (const s of SINGLE_SLOTS) {
    const id = slots[s.key];
    if (id) ids.push(id);
  }
  // ローラーは左右1組なので2個ずつ
  for (const id of slots.frontRollers) ids.push(id, id);
  for (const id of slots.rearRollers) ids.push(id, id);
  ids.push(...slots.others);
  return ids;
}

/** パーツを削除したときに構成から外す */
export function removePartFromSlots(slots: BuildSlots, partId: string): BuildSlots {
  const next = { ...slots };
  for (const s of SINGLE_SLOTS) if (next[s.key] === partId) next[s.key] = null;
  next.frontRollers = slots.frontRollers.filter((id) => id !== partId);
  next.rearRollers = slots.rearRollers.filter((id) => id !== partId);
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
    frontStay: null,
    rearStay: null,
    frontRollers: [],
    rearRollers: [],
    others: [],
  };
}

export const MAX_ROLLER_TIERS = 3;

export function isMultiSlot(key: SingleSlotKey | MultiSlotKey): key is MultiSlotKey {
  return key === 'frontRollers' || key === 'rearRollers' || key === 'others';
}

/** パーツを装着する。単体スロットは置き換え、ローラー・その他は追加（ローラーは最大段数まで） */
export function equipPart(slots: BuildSlots, key: SingleSlotKey | MultiSlotKey, partId: string): BuildSlots {
  if (!isMultiSlot(key)) return { ...slots, [key]: partId };
  const list = slots[key];
  if ((key === 'frontRollers' || key === 'rearRollers') && list.length >= MAX_ROLLER_TIERS) return slots;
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
