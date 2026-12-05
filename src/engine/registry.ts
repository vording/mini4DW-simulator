import type { CardDef, CardSet, Format } from './types';

// カード定義の登録簿。カードセットを追加するとここに登録される。
const defs = new Map<string, CardDef>();
const sets: CardSet[] = [];
const formats: Format[] = [];

export function registerSet(set: CardSet): void {
  if (sets.some((s) => s.id === set.id)) return;
  for (const c of set.cards) {
    if (defs.has(c.id)) throw new Error(`カードIDが重複しています: ${c.id}`);
    defs.set(c.id, { ...c, set: set.id });
  }
  sets.push(set);
  sets.sort((a, b) => a.order - b.order);
}

export function registerFormat(f: Format): void {
  if (!formats.some((x) => x.id === f.id)) formats.push(f);
}

export function getDef(id: string): CardDef {
  const d = defs.get(id);
  if (!d) throw new Error(`未登録のカード: ${id}`);
  return d;
}

export function hasDef(id: string): boolean {
  return defs.has(id);
}

export function allDefs(): CardDef[] {
  return [...defs.values()];
}

export function allSets(): CardSet[] {
  return sets;
}

export function allFormats(): Format[] {
  return formats;
}

export function getFormat(id: string): Format | undefined {
  return formats.find((f) => f.id === id);
}
