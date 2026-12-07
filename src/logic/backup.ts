import type { AppData, NumericLimit, Part, RegulationSet, SpeedCondition } from '../types';
import { NUMERIC_SPEC_KEYS, PART_CATEGORIES, PART_MATERIALS, SCHEMA_VERSION } from '../types';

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

export type ImportResult = { ok: true; data: AppData } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNonNegNum = (v: unknown): v is number => isNum(v) && v >= 0;
const isNumOrNull = (v: unknown): v is number | null => v === null || isNonNegNum(v);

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

function checkCondition(v: unknown, i: number): SpeedCondition {
  const w = `比較条件[${i + 1}]`;
  assert(
    isObj(v) && isStr(v.id) && isStr(v.label) && (v.motorId === null || isStr(v.motorId)) &&
      isStr(v.rpm) && isStr(v.gearRatio) && isStr(v.tireDiameterMm),
    `${w} の形式が不正です`,
  );
  return {
    id: v.id,
    label: v.label,
    motorId: v.motorId as string | null,
    rpm: v.rpm,
    gearRatio: v.gearRatio,
    tireDiameterMm: v.tireDiameterMm,
  };
}

function checkPart(v: unknown, i: number): Part {
  const w = `パーツ[${i + 1}]`;
  assert(isObj(v) && isStr(v.id) && isStr(v.name) && v.name.trim() !== '', `${w} の名前が不正です`);
  assert((PART_CATEGORIES as readonly unknown[]).includes(v.category), `${w} のカテゴリが不正です`);
  assert(v.material === '' || (PART_MATERIALS as readonly unknown[]).includes(v.material), `${w} の素材が不正です`);
  assert(isNonNegNum(v.quantity) && Number.isInteger(v.quantity), `${w} の数量が不正です`);
  assert(isNumOrNull(v.unitPrice), `${w} の単価が不正です`);
  assert(v.status === 'owned' || v.status === 'toBuy', `${w} の状態が不正です`);
  return {
    id: v.id,
    name: v.name,
    category: v.category as Part['category'],
    material: v.material as Part['material'],
    quantity: v.quantity,
    unitPrice: v.unitPrice as number | null,
    memo: isStr(v.memo) ? v.memo : '',
    status: v.status,
    updatedAt: isStr(v.updatedAt) ? v.updatedAt : new Date().toISOString(),
  };
}

/** AppData として検証する（localStorage の読み込みにも使う） */
export function validateAppData(d: unknown): ImportResult {
  try {
    assert(isObj(d), 'データの形式が不正です');
    assert(d.schemaVersion === SCHEMA_VERSION, `対応していないデータバージョンです（${String(d.schemaVersion)}）`);
    const motors = arr(d.motors, 'motors').map((m, i) => {
      assert(isObj(m) && isStr(m.id) && isStr(m.name) && isNum(m.rpm) && m.rpm > 0, `モーター[${i + 1}] が不正です`);
      return { id: m.id, name: m.name, rpm: m.rpm };
    });
    const gearRatios = arr(d.gearRatios, 'gearRatios').map((g, i) => {
      assert(isObj(g) && isStr(g.id) && isNum(g.ratio) && g.ratio > 0, `ギア比[${i + 1}] が不正です`);
      return { id: g.id, ratio: g.ratio };
    });
    const speedConditions = arr(d.speedConditions, 'speedConditions').map(checkCondition);
    assert(speedConditions.length >= 1 && speedConditions.length <= 3, '比較条件の数が不正です');
    const regulationSets = arr(d.regulationSets, 'regulationSets').map(checkRegulationSet);
    assert(regulationSets.length >= 1, 'レギュレーション設定が1つもありません');
    assert(isStr(d.activeRegulationSetId), '選択中のレギュレーションが不正です');
    const activeRegulationSetId = regulationSets.some((r) => r.id === d.activeRegulationSetId)
      ? d.activeRegulationSetId
      : regulationSets[0].id;
    const ms = d.machineSpec;
    assert(isObj(ms) && isObj(ms.values) && isStr(ms.motor) && isStr(ms.battery), '機体諸元の形式が不正です');
    const values = {} as AppData['machineSpec']['values'];
    for (const k of NUMERIC_SPEC_KEYS) {
      const v = (ms.values as Obj)[k];
      assert(isStr(v), `機体諸元.${k} が不正です`);
      values[k] = v;
    }
    const parts = arr(d.parts, 'parts').map(checkPart);
    return {
      ok: true,
      data: {
        schemaVersion: SCHEMA_VERSION,
        motors,
        gearRatios,
        speedConditions,
        regulationSets,
        activeRegulationSetId,
        machineSpec: { values, motor: ms.motor, battery: ms.battery },
        parts,
      },
    };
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
