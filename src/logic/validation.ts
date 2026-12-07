export interface ParseOptions {
  /** 下限（含む）。省略時は 0 */
  min?: number;
  /** true なら下限ちょうどを許さない（0より大きい、など） */
  exclusiveMin?: boolean;
  max?: number;
  integer?: boolean;
}

export interface ParseResult {
  /** 空欄・エラー時は null */
  value: number | null;
  error?: string;
}

/** 全角数字・全角記号を半角にそろえる */
export function normalizeNumberText(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－ー−]/g, '-')
    .replace(/[，,]/g, '')
    .trim();
}

/**
 * 数値入力を検証する。
 * - 空欄はエラーではなく「未入力」(value: null, error なし)
 * - 数値でない・負の数・範囲外・整数でない場合は error を返す
 */
export function parseNumberInput(text: string, options: ParseOptions = {}): ParseResult {
  const { min = 0, exclusiveMin = false, max, integer = false } = options;
  const normalized = normalizeNumberText(text);
  if (normalized === '') return { value: null };
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return { value: null, error: '数値を入力してください' };
  }
  const n = Number(normalized);
  if (!Number.isFinite(n)) return { value: null, error: '数値を入力してください' };
  if (n < 0 && min >= 0) return { value: null, error: '負の数は入力できません' };
  if (exclusiveMin ? n <= min : n < min) {
    return { value: null, error: exclusiveMin ? `${min}より大きい値を入力してください` : `${min}以上の値を入力してください` };
  }
  if (max !== undefined && n > max) return { value: null, error: `${max}以下の値を入力してください` };
  if (integer && !Number.isInteger(n)) return { value: null, error: '整数を入力してください' };
  return { value: n };
}
