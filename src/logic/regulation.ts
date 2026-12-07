import type { CheckItemResult, MachineSpec, NumericLimit, NumericSpecKey, RegulationSet } from '../types';
import { NUMERIC_SPEC_KEYS } from '../types';

export const SPEC_META: Record<NumericSpecKey, { label: string; unit: string; integer: boolean }> = {
  lengthMm: { label: '全長', unit: 'mm', integer: false },
  widthMm: { label: '全幅', unit: 'mm', integer: false },
  heightMm: { label: '全高', unit: 'mm', integer: false },
  groundClearanceMm: { label: '最低地上高', unit: 'mm', integer: false },
  weightG: { label: '重量', unit: 'g', integer: false },
  rollerCount: { label: 'ローラーの数', unit: '個', integer: true },
  tireDiameterMm: { label: 'タイヤ径', unit: 'mm', integer: false },
  tireWidthMm: { label: 'タイヤ幅', unit: 'mm', integer: false },
};

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function formatLimit(limit: NumericLimit, unit: string): string {
  const { min, max } = limit;
  if (min !== null && max !== null) return `${min}〜${max}${unit}`;
  if (min !== null) return `${min}${unit}以上`;
  if (max !== null) return `${max}${unit}以下`;
  return '制限なし';
}

export function checkNumeric(key: NumericSpecKey, value: number | null, limit: NumericLimit): CheckItemResult {
  const meta = SPEC_META[key];
  const base = { key, label: meta.label, unit: meta.unit };
  if (value === null) return { ...base, status: 'unset', reason: '値が不明です' };
  const withValue = { ...base, value: String(value) };
  if (limit.max !== null && value > limit.max) {
    const excess = round(value - limit.max);
    return { ...withValue, status: 'ng', excess, reason: `上限 ${limit.max}${meta.unit} を ${excess}${meta.unit} 超えています` };
  }
  if (limit.min !== null && value < limit.min) {
    const excess = round(value - limit.min);
    return { ...withValue, status: 'ng', excess, reason: `下限 ${limit.min}${meta.unit} に ${-excess}${meta.unit} 足りません` };
  }
  return { ...withValue, status: 'ok' };
}

function checkInList(key: 'motor' | 'battery', label: string, value: string, allowed: string[]): CheckItemResult {
  if (value.trim() === '') return { key, label, status: 'unset', reason: '未装着' };
  if (allowed.includes(value)) return { key, label, status: 'ok', value };
  return { key, label, status: 'ng', value, reason: `「${value}」はこのレギュレーションで使用できません` };
}

export function checkMachine(spec: MachineSpec, set: RegulationSet): CheckItemResult[] {
  return [
    ...NUMERIC_SPEC_KEYS.map((k) => checkNumeric(k, spec.values[k], set.limits[k])),
    checkInList('motor', '使用モーター', spec.motor, set.allowedMotors),
    checkInList('battery', '使用電池', spec.battery, set.allowedBatteries),
    spec.fitIssues.length > 0
      ? { key: 'fit', label: '取り付け', status: 'ng', reason: spec.fitIssues.join(' / ') }
      : { key: 'fit', label: '取り付け', status: 'ok', value: 'シャーシに合っています' },
  ];
}

export interface CheckSummary {
  ok: number;
  ng: number;
  pending: number;
  allOk: boolean;
}

export function summarize(results: CheckItemResult[]): CheckSummary {
  const ok = results.filter((r) => r.status === 'ok').length;
  const ng = results.filter((r) => r.status === 'ng').length;
  const pending = results.length - ok - ng;
  return { ok, ng, pending, allOk: ng === 0 && pending === 0 };
}

export function validateRegulationSet(set: RegulationSet): string[] {
  const errors: string[] = [];
  if (set.name.trim() === '') errors.push('セット名を入力してください');
  for (const k of NUMERIC_SPEC_KEYS) {
    const { min, max } = set.limits[k];
    const label = SPEC_META[k].label;
    if ((min !== null && min < 0) || (max !== null && max < 0)) errors.push(`${label}：負の数は設定できません`);
    if (min !== null && max !== null && min > max) errors.push(`${label}：下限が上限より大きくなっています`);
  }
  return errors;
}
