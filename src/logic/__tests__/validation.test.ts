import { describe, expect, it } from 'vitest';
import { normalizeNumberText, parseNumberInput } from '../validation';

describe('parseNumberInput', () => {
  it('空欄は未入力（エラーなし）', () => {
    expect(parseNumberInput('')).toEqual({ value: null });
    expect(parseNumberInput('   ')).toEqual({ value: null });
  });
  it('通常の数値', () => {
    expect(parseNumberInput('12.5').value).toBe(12.5);
    expect(parseNumberInput('.5').value).toBe(0.5);
    expect(parseNumberInput('3.').value).toBe(3);
  });
  it('全角数字を受け付ける', () => {
    expect(parseNumberInput('１２３．４').value).toBe(123.4);
  });
  it('桁区切りカンマを受け付ける', () => {
    expect(parseNumberInput('20,000').value).toBe(20000);
  });
  it('負の数はエラー', () => {
    const r = parseNumberInput('-1');
    expect(r.value).toBeNull();
    expect(r.error).toBe('負の数は入力できません');
  });
  it('数値でない文字はエラー', () => {
    expect(parseNumberInput('abc').error).toBe('数値を入力してください');
    expect(parseNumberInput('1e3').error).toBe('数値を入力してください');
    expect(parseNumberInput('1.2.3').error).toBe('数値を入力してください');
  });
  it('整数指定で小数はエラー', () => {
    expect(parseNumberInput('2.5', { integer: true }).error).toBe('整数を入力してください');
    expect(parseNumberInput('2', { integer: true }).value).toBe(2);
  });
  it('exclusiveMin で 0 を拒否', () => {
    expect(parseNumberInput('0', { exclusiveMin: true }).error).toBe('0より大きい値を入力してください');
    expect(parseNumberInput('0').value).toBe(0);
  });
  it('max を超えるとエラー', () => {
    expect(parseNumberInput('11', { max: 10 }).error).toBe('10以下の値を入力してください');
  });
});

describe('normalizeNumberText', () => {
  it('全角マイナスも半角に', () => {
    expect(normalizeNumberText('－５')).toBe('-5');
  });
});
