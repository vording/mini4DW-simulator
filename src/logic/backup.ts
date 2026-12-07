import type {
  AppData,
  BuildSlots,
  MachineBuild,
  NumericLimit,
  Part,
  PartSpec,
  RegulationSet,
  RpmMeasurement,
} from '../types';
import { NUMERIC_SPEC_KEYS, PART_CATEGORIES, PART_MATERIALS, SCHEMA_VERSION } from '../types';
import { createDefaultData, defaultParts, DEFAULT_RPM_SETTINGS } from '../storage/defaults';
import { equippedIds } from './parts';
import { SPEC_FIELDS, SPEC_KIND_BY_CATEGORY, emptySpec, specForCategory } from './parts';
import { newId } from './id';

export const EXPORT_APP_ID = 'mini4wd-race-prep';

export interface ExportFile {
  app: typeof EXPORT_APP_ID;
  exportedAt: string;
  data: AppData;
}

export function exportData(data: AppData, now = new Date()): string {
  const file: ExportFile = { app: EXPORT_APP_ID, exportedAt: now.toISOString(), data };
  return JSON.stringify(file, null, 2);
}

export function exportFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `mini4wd-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

/** migratedFrom: 旧形式から変換したときの元のバージョン */
export type ImportResult = { ok: true; data: AppData; migratedFrom?: 1 | 2 | 3 } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNonNegNum = (v: unknown): v is number => isNum(v) && v >= 0;
const isNumOrNull = (v: unknown): v is number | null => v === null || isNonNegNum(v);
const isIdOrNull = (v: unknown): v is string | null => v === null || isStr(v);

class ValidationError extends Error {}
function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new ValidationError(msg);
}
function arr(v: unknown, name: string): unknown[] {
  assert(Array.isArray(v), `${name} が配列ではありません`);
  return v as unknown[];
}

function checkLimit(v: unknown, where: string): NumericLimit {
  assert(isObj(v) && isNumOrNull(v.min) && isNumOrNull(v.max), `${where} の規定値が不正です`);
  return { min: v.min as number | null, max: v.max as number | null };
}

function checkRegulationSet(v: unknown, i: number): RegulationSet {
  const w = `レギュレーション設定[${i + 1}]`;
  assert(isObj(v) && isStr(v.id) && isStr(v.name) && isObj(v.limits), `${w} の形式が不正です`);
  const limits = {} as RegulationSet['limits'];
  for (const k of NUMERIC_SPEC_KEYS) limits[k] = checkLimit((v.limits as Obj)[k], `${w}.${k}`);
  const motors = arr(v.allowedMotors, `${w}.allowedMotors`);
  const batteries = arr(v.allowedBatteries, `${w}.allowedBatteries`);
  assert(motors.every(isStr) && batteries.every(isStr), `${w} のモーター/電池リストが不正です`);
  return { id: v.id, name: v.name, limits, allowedMotors: motors as string[], allowedBatteries: batteries as string[] };
}

/**
 * スペックを検証する。lenient（旧形式の変換時）なら種類の違い・項目の不足を許し、使える値だけ引き継ぐ
 */
function checkSpec(v: unknown, category: Part['category'], w: string, lenient: boolean): PartSpec {
  const kind = SPEC_KIND_BY_CATEGORY[category];
  assert(isObj(v) && (lenient || v.kind === kind), `${w} のスペックの種類が不正です`);
  const spec = emptySpec(kind) as unknown as Record<string, unknown>;
  for (const f of SPEC_FIELDS[kind]) {
    const val = (v as Obj)[f.key] ?? null;
    const ok = val === null || (isNum(val) && (f.allowNegative || val >= 0));
    if (lenient && !ok) continue;
    assert(ok, `${w} のスペック（${f.label}）が不正です`);
    spec[f.key] = val;
  }
  return spec as unknown as PartSpec;
}

function checkPart(v: unknown, i: number, lenient = false): Part {
  const w = `パーツ[${i + 1}]`;
  assert(isObj(v) && isStr(v.id) && isStr(v.name) && v.name.trim() !== '', `${w} の名前が不正です`);
  assert((PART_CATEGORIES as readonly unknown[]).includes(v.category), `${w} のカテゴリが不正です`);
  const category = v.category as Part['category'];
  assert(v.material === '' || (PART_MATERIALS as readonly unknown[]).includes(v.material), `${w} の素材が不正です`);
  assert(isNonNegNum(v.ownedQty) && Number.isInteger(v.ownedQty), `${w} の所持数が不正です`);
  assert(isNumOrNull(v.unitPrice), `${w} の単価が不正です`);
  assert(isNumOrNull(v.weightG), `${w} の重量が不正です`);
  return {
    id: v.id,
    name: v.name,
    category,
    material: v.material as Part['material'],
    ownedQty: v.ownedQty,
    unitPrice: v.unitPrice as number | null,
    weightG: v.weightG as number | null,
    spec: checkSpec(v.spec, category, w, lenient),
    memo: isStr(v.memo) ? v.memo : '',
    itemNo: isStr(v.itemNo) && v.itemNo.trim() !== '' ? v.itemNo.trim() : null,
    builtin: v.builtin === true,
    updatedAt: isStr(v.updatedAt) ? v.updatedAt : new Date().toISOString(),
  };
}

function checkBuild(v: unknown, i: number, partIds: Set<string>): MachineBuild {
  const w = `マシン構成[${i + 1}]`;
  assert(isObj(v) && isStr(v.id) && isStr(v.name) && isObj(v.slots), `${w} の形式が不正です`);
  const s = v.slots as Obj;
  const single = (k: keyof BuildSlots): string | null => {
    const id = s[k];
    assert(isIdOrNull(id), `${w}.${k} が不正です`);
    return id !== null && partIds.has(id) ? id : null; // 存在しないパーツは外す
  };
  const multi = (k: keyof BuildSlots): string[] => {
    const list = arr(s[k], `${w}.${k}`);
    assert(list.every(isStr), `${w}.${k} が不正です`);
    return (list as string[]).filter((id) => partIds.has(id));
  };
  const o = isObj(v.overrides) ? v.overrides : {};
  const ov = (k: string) => {
    assert(o[k] === undefined || isNumOrNull(o[k]), `${w} の実測値が不正です`);
    return (o[k] ?? null) as number | null;
  };
  assert(isNonNegNum(v.extraWeightG), `${w} の追加重量が不正です`);
  return {
    id: v.id,
    name: v.name,
    slots: {
      chassis: single('chassis'),
      motor: single('motor'),
      gear: single('gear'),
      tire: single('tire'),
      battery: single('battery'),
      frontStay: single('frontStay'),
      rearStay: single('rearStay'),
      frontRollers: multi('frontRollers'),
      rearRollers: multi('rearRollers'),
      others: multi('others'),
    },
    extraWeightG: v.extraWeightG,
    overrides: {
      lengthMm: ov('lengthMm'),
      widthMm: ov('widthMm'),
      heightMm: ov('heightMm'),
      groundClearanceMm: ov('groundClearanceMm'),
    },
    memo: isStr(v.memo) ? v.memo : '',
  };
}

function checkMeasurement(v: unknown, i: number): RpmMeasurement {
  const w = `回転数の記録[${i + 1}]`;
  assert(
    isObj(v) && isStr(v.id) && isIdOrNull(v.partId) && isNonNegNum(v.frequencyHz) && isNonNegNum(v.rpm) &&
      isNum(v.multiplier) && v.multiplier > 0 && isStr(v.measuredAt),
    `${w} の形式が不正です`,
  );
  return {
    id: v.id,
    partId: v.partId as string | null,
    label: isStr(v.label) ? v.label : '',
    frequencyHz: v.frequencyHz,
    multiplier: v.multiplier,
    rpm: v.rpm,
    measuredAt: v.measuredAt,
    memo: isStr(v.memo) ? v.memo : '',
  };
}

function validateLatest(d: Obj, lenient = false): AppData {
  const parts = arr(d.parts, 'parts').map((p, i) => checkPart(p, i, lenient));
  const partIds = new Set(parts.map((p) => p.id));
  const builds = arr(d.builds, 'builds').map((b, i) => checkBuild(b, i, partIds));
  assert(builds.length >= 1, 'マシン構成が1つもありません');
  const regulationSets = arr(d.regulationSets, 'regulationSets').map(checkRegulationSet);
  assert(regulationSets.length >= 1, 'レギュレーション設定が1つもありません');
  const has = <T extends { id: string }>(list: T[], id: unknown) => isStr(id) && list.some((x) => x.id === id);
  const rs = isObj(d.rpmSettings) ? d.rpmSettings : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    parts,
    builds,
    editingBuildId: has(builds, d.editingBuildId) ? (d.editingBuildId as string) : builds[0].id,
    baseBuildId: has(builds, d.baseBuildId) ? (d.baseBuildId as string) : null,
    regulationSets,
    activeRegulationSetId: has(regulationSets, d.activeRegulationSetId)
      ? (d.activeRegulationSetId as string)
      : regulationSets[0].id,
    rpmMeasurements: arr(d.rpmMeasurements ?? [], 'rpmMeasurements').map(checkMeasurement),
    rpmSettings: {
      multiplier: isNum(rs.multiplier) && rs.multiplier > 0 ? rs.multiplier : DEFAULT_RPM_SETTINGS.multiplier,
      durationSec: isNum(rs.durationSec) && rs.durationSec > 0 ? rs.durationSec : DEFAULT_RPM_SETTINGS.durationSec,
    },
  };
}

/**
 * 旧形式（v1：所持/欲しい・モータープリセット）から変換する。
 * - 「所持」のパーツは所持数をそのまま、「買う」のパーツは所持数 0 にする
 * - モータープリセットはモーターパーツに統合（同名の仮データがあれば回転数を上書き）
 * - レギュレーション設定は引き継ぐ。速度計算の入力・機体諸元は破棄
 */
function migrateV1(d: Obj): AppData {
  const fresh = createDefaultData();
  const parts: Part[] = [...fresh.parts];

  for (const [i, raw] of arr(d.parts ?? [], 'parts').entries()) {
    const w = `パーツ[${i + 1}]`;
    assert(isObj(raw) && isStr(raw.name) && raw.name.trim() !== '', `${w} の名前が不正です`);
    const category = (PART_CATEGORIES as readonly unknown[]).includes(raw.category)
      ? (raw.category as Part['category'])
      : 'その他';
    const qty = isNonNegNum(raw.quantity) ? Math.floor(raw.quantity) : 0;
    parts.push({
      id: isStr(raw.id) ? raw.id : newId(),
      name: raw.name,
      category,
      material: (PART_MATERIALS as readonly unknown[]).includes(raw.material) ? (raw.material as Part['material']) : '',
      ownedQty: raw.status === 'owned' ? qty : 0,
      unitPrice: isNumOrNull(raw.unitPrice) ? raw.unitPrice : null,
      weightG: null,
      spec: specForCategory(category),
      memo: isStr(raw.memo) ? raw.memo : '',
      itemNo: null,
      builtin: false,
      updatedAt: isStr(raw.updatedAt) ? raw.updatedAt : new Date().toISOString(),
    });
  }

  for (const raw of Array.isArray(d.motors) ? d.motors : []) {
    if (!isObj(raw) || !isStr(raw.name) || !isNum(raw.rpm) || raw.rpm <= 0) continue;
    const existing = parts.find((p) => p.category === 'モーター' && p.name === raw.name);
    if (existing && existing.spec.kind === 'motor') {
      existing.spec = { ...existing.spec, rpm: raw.rpm };
    } else {
      parts.push({
        id: newId(),
        name: raw.name,
        category: 'モーター',
        material: '',
        ownedQty: 0,
        unitPrice: null,
        weightG: null,
        spec: { kind: 'motor', rpm: raw.rpm, stallTorqueMNm: null },
        memo: '',
        itemNo: null,
        builtin: false,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  let regulationSets = fresh.regulationSets;
  let activeRegulationSetId = fresh.activeRegulationSetId;
  if (Array.isArray(d.regulationSets) && d.regulationSets.length > 0) {
    regulationSets = d.regulationSets.map(checkRegulationSet);
    activeRegulationSetId =
      isStr(d.activeRegulationSetId) && regulationSets.some((r) => r.id === d.activeRegulationSetId)
        ? d.activeRegulationSetId
        : regulationSets[0].id;
  }

  return { ...fresh, parts, regulationSets, activeRegulationSetId };
}

/**
 * v2・v3 → v4：同梱パーツを効果つきの汎用パーツに入れ替える。
 * - 旧同梱パーツ（builtin）のうち、所持数 0・どの構成でも未使用・回転数の記録もないものは削除する
 * - 残したパーツのスペックは新しい形式に変換し、使える値だけ引き継ぐ（効果の項目は未入力）
 * - 新しい汎用パーツを追加する（同名のパーツが既にあれば追加しない）
 * - レギュレーションの使用可能モーターに旧同梱モーターの名前が入っていれば、新しいモーター名を追加する
 */
export function migrateBuiltinParts(d: Obj): AppData {
  const old = validateLatest(d, true);
  const used = new Set<string>();
  for (const b of old.builds) for (const id of equippedIds(b.slots)) used.add(id);
  for (const m of old.rpmMeasurements) if (m.partId) used.add(m.partId);
  const oldBuiltinMotors = new Set(old.parts.filter((p) => p.builtin && p.category === 'モーター').map((p) => p.name));
  const kept = old.parts.filter((p) => !(p.builtin && p.ownedQty === 0 && !used.has(p.id)));
  const names = new Set(kept.map((p) => p.name));
  const added = defaultParts().filter((p) => !names.has(p.name));
  const newMotors = added.filter((p) => p.category === 'モーター').map((p) => p.name);
  const regulationSets = old.regulationSets.map((r) =>
    r.allowedMotors.some((m) => oldBuiltinMotors.has(m))
      ? { ...r, allowedMotors: [...new Set([...r.allowedMotors, ...newMotors])] }
      : r,
  );
  return { ...old, parts: [...kept, ...added], regulationSets };
}

/** AppData として検証する（localStorage の読み込みにも使う）。旧形式は変換する */
export function validateAppData(d: unknown): ImportResult {
  try {
    assert(isObj(d), 'データの形式が不正です');
    if (d.schemaVersion === 1) return { ok: true, data: migrateV1(d), migratedFrom: 1 };
    if (d.schemaVersion === 2 || d.schemaVersion === 3) {
      return { ok: true, data: migrateBuiltinParts(d), migratedFrom: d.schemaVersion };
    }
    assert(d.schemaVersion === SCHEMA_VERSION, `対応していないデータバージョンです（${String(d.schemaVersion)}）`);
    return { ok: true, data: validateLatest(d) };
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
}

export function importData(json: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'JSONとして読み込めませんでした' };
  }
  if (!isObj(parsed) || parsed.app !== EXPORT_APP_ID) {
    return { ok: false, error: 'このアプリのバックアップファイルではありません' };
  }
  return validateAppData(parsed.data);
}
