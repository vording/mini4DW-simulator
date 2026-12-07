import { describe, expect, it } from 'vitest';
import { exportData, exportFileName, importData, validateAppData } from '../backup';
import { createDefaultData } from '../../storage/defaults';
import type { AppData } from '../../types';

function sample(): AppData {
  const d = createDefaultData();
  d.parts.push({
    id: 'p1', name: 'ローラー', category: 'ローラー', material: 'アルミ', quantity: 4,
    unitPrice: 800, memo: 'メモ', status: 'toBuy', updatedAt: '2026-12-07T00:00:00.000Z',
  });
  d.speedConditions[0].rpm = '20000';
  return d;
}

describe('export / import', () => {
  it('往復で同じデータに戻る', () => {
    const d = sample();
    const r = importData(exportData(d));
    expect(r).toEqual({ ok: true, data: d });
  });
  it('壊れた JSON を拒否', () => {
    expect(importData('{oops')).toEqual({ ok: false, error: 'JSONとして読み込めませんでした' });
  });
  it('他のアプリのファイルを拒否', () => {
    expect(importData(JSON.stringify({ foo: 1 }))).toEqual({ ok: false, error: 'このアプリのバックアップファイルではありません' });
  });
  it('不正なパーツを拒否', () => {
    const d = sample() as unknown as { parts: Record<string, unknown>[] };
    d.parts[0].quantity = -1;
    const r = importData(exportData(d as unknown as AppData));
    expect(r).toEqual({ ok: false, error: 'パーツ[1] の数量が不正です' });
  });
  it('バージョン違いを拒否', () => {
    const d = { ...sample(), schemaVersion: 99 } as unknown as AppData;
    const r = importData(exportData(d));
    expect(r.ok).toBe(false);
  });
  it('存在しない選択中レギュレーションは先頭に補正', () => {
    const d = { ...sample(), activeRegulationSetId: 'nope' };
    const r = validateAppData(d);
    expect(r.ok && r.data.activeRegulationSetId).toBe(d.regulationSets[0].id);
  });
  it('ファイル名', () => {
    expect(exportFileName(new Date(2026, 11, 7, 9, 5))).toBe('mini4wd-backup-20261207-0905.json');
  });
});
