import type {
  AppData,
  Course,
  CourseSection,
  BuildSlots,
  KnowledgeNote,
  MachineBuild,
  NumericLimit,
  Part,
  PartSpec,
  RegulationSet,
  RollerSide,
  RollerSlotKey,
  RpmMeasurement,
} from '../types';
import { NUMERIC_SPEC_KEYS, PART_CATEGORIES, PART_MATERIALS, SCHEMA_VERSION } from '../types';
import { createDefaultData, defaultParts, defaultRegulationSet, DEFAULT_RPM_SETTINGS } from '../storage/defaults';
import { cloneCourse, COURSE_PRESETS, DEFAULT_COURSE, LEGACY_PRESET_NAMES, validCourse } from './course';
import { isSectionId, MAX_SECTION_COUNT } from './sections';
import { ROLLER_SLOTS, ROLLER_TIERS, SPEC_FIELDS, SPEC_KIND_BY_CATEGORY, emptySpec, rollerKey, rollersFromList } from './parts';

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
export type ImportResult = { ok: true; data: AppData; migratedFrom?: 1 | 2 | 3 | 4 } | { ok: false; error: string };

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
  const raw = v.limits as Obj;
  // タイヤの規定がない旧データは公式規則の値で補い、初期セットのローラー数の上限（6個）は外す
  const legacy = !('tireDiameterMm' in raw);
  const official = defaultRegulationSet([]).limits;
  for (const k of NUMERIC_SPEC_KEYS) limits[k] = legacy && !(k in raw) ? { ...official[k] } : checkLimit(raw[k], `${w}.${k}`);
  if (legacy && v.name === '公式大会用（仮）' && limits.rollerCount.max === 6) limits.rollerCount = { min: null, max: null };
  const motors = arr(v.allowedMotors, `${w}.allowedMotors`);
  const batteries = arr(v.allowedBatteries, `${w}.allowedBatteries`);
  assert(motors.every(isStr) && batteries.every(isStr), `${w} のモーター/電池リストが不正です`);
  // 以前の初期セットの名前は、今のテンプレートの名前にそろえる
  const name = v.name === '公式大会用（仮）' ? '公認競技会規則' : v.name;
  return { id: v.id, name, limits, allowedMotors: motors as string[], allowedBatteries: batteries as string[] };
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
    const ok = val === null || (isNum(val) && (f.allowNegative || val >= 0) && (f.max === undefined || val <= f.max));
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
  assert(isNumOrNull(v.unitPrice), `${w} の単価が不正です`);
  assert(isNumOrNull(v.weightG), `${w} の重量が不正です`);
  return {
    id: v.id,
    name: v.name,
    category,
    material: v.material as Part['material'],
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
  const legacyStay = (k: string): string[] => {
    const id = s[k];
    assert(id === undefined || isIdOrNull(id), `${w}.${k} が不正です`);
    return typeof id === 'string' && partIds.has(id) ? [id] : [];
  };
  // ローラー：段ごとのスロット。旧データ（frontRollers: 下の段から順の配列）は段に振り分ける
  const rollers = (side: RollerSide) => {
    const legacy = `${side}Rollers`;
    if (legacy in s) {
      const list = arr(s[legacy], `${w}.${legacy}`);
      assert(list.every(isStr), `${w}.${legacy} が不正です`);
      return rollersFromList(side, (list as string[]).filter((id) => partIds.has(id))) as Pick<BuildSlots, RollerSlotKey>;
    }
    const out = {} as Pick<BuildSlots, RollerSlotKey>;
    for (const t of ROLLER_TIERS) {
      const k = rollerKey(side, t);
      out[k] = s[k] === undefined ? null : single(k);
    }
    return out;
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
      // 旧データ（frontStay / rearStay の1枚だけ）は配列にする
      frontStays: 'frontStays' in s ? multi('frontStays') : legacyStay('frontStay'),
      rearStays: 'rearStays' in s ? multi('rearStays') : legacyStay('rearStay'),
      ...rollers('front'),
      ...rollers('rear'),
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

/** コース設定。無い・不正なら標準のコースにする（古いデータには無い） */
/** コースのセクション。セクションのない旧データは、同じ名前のひな形があればその構成を使う */
function checkSections(v: unknown, name: string): CourseSection[] {
  if (!Array.isArray(v)) return COURSE_PRESETS.find((p) => p.name === name)?.sections.map((x) => ({ ...x })) ?? [];
  const out: CourseSection[] = [];
  for (const x of v) {
    if (!isObj(x) || !isSectionId(x.type) || !isNum(x.count)) continue;
    const count = Math.round(x.count);
    if (count < 1 || count > MAX_SECTION_COUNT || out.some((o) => o.type === x.type)) continue;
    out.push({ type: x.type, count });
  }
  return out;
}

const MAX_NOTE_TEXT = 2000;

/** 自分で書いたセッティングのメモ。壊れたものは読み飛ばす */
function checkNotes(v: unknown): KnowledgeNote[] {
  if (!Array.isArray(v)) return [];
  const out: KnowledgeNote[] = [];
  for (const x of v) {
    if (!isObj(x) || !isStr(x.id) || !isStr(x.title) || !x.title.trim()) continue;
    const sources = Array.isArray(x.sources)
      ? x.sources
          .filter((s): s is Obj => isObj(s) && isStr(s.url) && /^https?:\/\//.test(s.url))
          .map((s) => ({ label: isStr(s.label) ? s.label.slice(0, 200) : '', url: (s.url as string).slice(0, 500) }))
      : [];
    out.push({
      id: x.id,
      title: x.title.slice(0, 200),
      sections: Array.isArray(x.sections) ? [...new Set(x.sections.filter(isSectionId))] : [],
      body: isStr(x.body) ? x.body.slice(0, MAX_NOTE_TEXT) : '',
      sources,
      builtin: false,
    });
  }
  return out;
}

function checkCourse(v: unknown): Course {
  if (!isObj(v) || (isStr(v.name) && LEGACY_PRESET_NAMES.includes(v.name))) return cloneCourse(DEFAULT_COURSE);
  const c = {
    name: isStr(v.name) ? v.name : DEFAULT_COURSE.name,
    lengthM: v.lengthM,
    // レーン数のない旧データは、短いコース（家庭用）は3レーン、それ以外は5レーンとみなす
    laneCount: v.laneCount ?? (typeof v.lengthM === 'number' && v.lengthM < 15 ? 3 : 5),
    straightPct: v.straightPct,
    cornerCount: v.cornerCount,
    jumpCount: v.jumpCount,
    jumpAngleDeg: v.jumpAngleDeg,
    sections: checkSections(v.sections, isStr(v.name) ? v.name : ''),
  } as Course;
  return validCourse(c) ? c : cloneCourse(DEFAULT_COURSE);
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
    course: checkCourse(d.course),
    knowledgeNotes: checkNotes(d.knowledgeNotes),
    rpmSettings: {
      multiplier: isNum(rs.multiplier) && rs.multiplier > 0 ? rs.multiplier : DEFAULT_RPM_SETTINGS.multiplier,
      durationSec: isNum(rs.durationSec) && rs.durationSec > 0 ? rs.durationSec : DEFAULT_RPM_SETTINGS.durationSec,
    },
  };
}

/**
 * 旧形式（v1）から変換する。パーツ・速度計算の入力は汎用パーツ一式に置き換え、レギュレーション設定だけ引き継ぐ
 */
function migrateV1(d: Obj): AppData {
  const fresh = createDefaultData();
  let regulationSets = fresh.regulationSets;
  let activeRegulationSetId = fresh.activeRegulationSetId;
  if (Array.isArray(d.regulationSets) && d.regulationSets.length > 0) {
    regulationSets = d.regulationSets.map(checkRegulationSet);
    activeRegulationSetId =
      isStr(d.activeRegulationSetId) && regulationSets.some((r) => r.id === d.activeRegulationSetId)
        ? d.activeRegulationSetId
        : regulationSets[0].id;
  }
  return { ...fresh, regulationSets, activeRegulationSetId };
}

/**
 * パーツをアプリ同梱の汎用パーツ一式だけにする（v2〜v4 からの変換）。
 * - 汎用パーツと同じ名前・カテゴリの同梱パーツ（builtin）は、編集した値を残してそのまま使う
 * - それ以外のパーツ（自分で登録したもの・以前の同梱データ）は削除する
 * - 構成・回転数の記録で使っていたパーツは、同じ名前の汎用パーツに付け替える（なければ外す）
 * - レギュレーションの使用可能モーターに旧同梱モーターの名前が入っていれば、汎用モーターの名前を追加する
 */
export function migrateToBuiltinParts(d: Obj): AppData {
  const old = validateLatest(d, true);
  const defaults = defaultParts();
  // 編集済みの汎用パーツは残す。新しく増えたスペック項目（未入力）は初期値で補う
  const parts = defaults.map((def) => {
    const kept = old.parts.find((p) => p.builtin && p.name === def.name && p.category === def.category && p.spec.kind === def.spec.kind);
    if (!kept) return def;
    // 単価・重量が未入力なら初期値で補う
    const filled = { ...kept, unitPrice: kept.unitPrice ?? def.unitPrice, weightG: kept.weightG ?? def.weightG };
    const spec = { ...kept.spec } as Record<string, unknown>;
    for (const [k, v] of Object.entries(def.spec)) if (spec[k] === null || spec[k] === undefined) spec[k] = v;
    return { ...filled, spec: spec as unknown as Part['spec'] };
  });
  const byName = new Map(parts.map((p) => [p.name, p.id]));
  const keptIds = new Set(parts.map((p) => p.id));
  const oldById = new Map(old.parts.map((p) => [p.id, p]));
  const remap = (id: string | null): string | null => {
    if (id === null) return null;
    if (keptIds.has(id)) return id;
    const name = oldById.get(id)?.name;
    return (name && byName.get(name)) ?? null;
  };
  const list = (ids: string[]) => ids.map(remap).filter((x): x is string => x !== null);
  const builds = old.builds.map((b) => ({
    ...b,
    slots: {
      chassis: remap(b.slots.chassis),
      motor: remap(b.slots.motor),
      gear: remap(b.slots.gear),
      tire: remap(b.slots.tire),
      battery: remap(b.slots.battery),
      frontStays: list(b.slots.frontStays),
      rearStays: list(b.slots.rearStays),
      ...(Object.fromEntries(ROLLER_SLOTS.map((r) => [r.key, remap(b.slots[r.key])])) as Pick<BuildSlots, RollerSlotKey>),
      others: list(b.slots.others),
    },
  }));
  const rpmMeasurements = old.rpmMeasurements.map((m) => ({ ...m, partId: remap(m.partId) }));
  const oldBuiltinMotors = new Set(old.parts.filter((p) => p.builtin && p.category === 'モーター').map((p) => p.name));
  const motorNames = parts.filter((p) => p.category === 'モーター').map((p) => p.name);
  // 新しく増えた汎用モーター（両軸モーターなど）も使用可能リストに足す
  const oldNames = new Set(old.parts.map((p) => p.name));
  const newMotorNames = motorNames.filter((n) => !oldNames.has(n));
  const batteryNames = parts.filter((p) => p.category === '電池').map((p) => p.name);
  const regulationSets = old.regulationSets.map((r) => {
    // 汎用モーターを使っているリストには、新しく増えた汎用モーターだけを足す（外したモーターは戻さない）
    const usesBuiltinMotors = r.allowedMotors.some((m) => oldBuiltinMotors.has(m));
    const allowedMotors = usesBuiltinMotors ? [...new Set([...r.allowedMotors, ...newMotorNames])] : r.allowedMotors;
    // 電池の名前が今の汎用パーツと1つも合わない（旧バージョンの名前のまま）なら、今の電池の名前に置き換える
    const allowedBatteries = r.allowedBatteries.some((b) => batteryNames.includes(b))
      ? r.allowedBatteries
      : [...new Set([...batteryNames, ...r.allowedBatteries.filter((b) => !batteryNames.some((n) => n.startsWith(b)))])];
    return { ...r, allowedMotors, allowedBatteries };
  });
  return { ...old, parts, builds, rpmMeasurements, regulationSets };
}

/** AppData として検証する（localStorage の読み込みにも使う）。旧形式は変換する */
export function validateAppData(d: unknown): ImportResult {
  try {
    assert(isObj(d), 'データの形式が不正です');
    if (d.schemaVersion === 1) return { ok: true, data: migrateV1(d), migratedFrom: 1 };
    if (d.schemaVersion === 2 || d.schemaVersion === 3 || d.schemaVersion === 4) {
      return { ok: true, data: migrateToBuiltinParts(d), migratedFrom: d.schemaVersion };
    }
    assert(d.schemaVersion === SCHEMA_VERSION, `対応していないデータバージョンです（${String(d.schemaVersion)}）`);
    // 最新形式でも、汎用パーツ一式以外のパーツは受け付けない（足りないパーツは補う）
    return { ok: true, data: migrateToBuiltinParts({ ...d, ...validateLatest(d) }) };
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
