/**
 * シャーシの見た目の特徴（上面図用）。数値の性能とは別に、図でシャーシを見分けるためのもの。
 * 汎用パーツの名前ごとに決め、知らないシャーシはモーター位置から系統だけ決める。
 */
export type ChassisFamily = 'rear' | 'front' | 'mid';

export interface ChassisShape {
  /** 前端の形：flat=平らでバンパー付き / round=丸い / pointed=細く尖る / wide=幅広（フロントモーター） */
  nose: 'flat' | 'round' | 'pointed' | 'wide';
  /** 後端の形 */
  tail: 'square' | 'round' | 'narrow';
  /** 肉抜き穴の形 */
  holes: 'none' | 'round' | 'triangle' | 'slot' | 'hex';
  /** 前・中央・後ろの3分割（ネジ留め） */
  split: boolean;
  /** 側面のサイドガード */
  skirts: boolean;
  /** 電池の下の大きな窓（電池を下から入れるタイプ） */
  window: boolean;
}

export const FAMILY_LABEL: Record<ChassisFamily, string> = {
  rear: 'リヤモーター',
  front: 'フロントモーター',
  mid: 'ミッドシップ（両軸）',
};

export function chassisFamily(motorPosPct: number): ChassisFamily {
  if (motorPosPct <= 25) return 'front';
  if (motorPosPct >= 75) return 'rear';
  return 'mid';
}

const BASE: ChassisShape = { nose: 'round', tail: 'square', holes: 'none', split: false, skirts: false, window: false };

const SHAPES: Record<string, Partial<ChassisShape>> = {
  スーパーIIシャーシ: { nose: 'flat', tail: 'square' },
  スーパーXXシャーシ: { nose: 'pointed', tail: 'square', holes: 'slot', skirts: true },
  'スーパーTZ-Xシャーシ': { nose: 'round', tail: 'round', holes: 'round' },
  ARシャーシ: { nose: 'flat', tail: 'square', holes: 'triangle', window: true },
  VZシャーシ: { nose: 'round', tail: 'narrow', holes: 'hex', window: true },
  'FM-Aシャーシ': { nose: 'wide', tail: 'narrow', holes: 'slot' },
  MSシャーシ: { nose: 'flat', tail: 'square', split: true, skirts: true },
  MEシャーシ: { nose: 'pointed', tail: 'round', holes: 'slot', window: true },
  MAシャーシ: { nose: 'round', tail: 'square', holes: 'triangle', skirts: true },
};

export function chassisShape(name: string | undefined, family: ChassisFamily): ChassisShape {
  const known = name ? SHAPES[name] : undefined;
  if (known) return { ...BASE, ...known };
  return { ...BASE, nose: family === 'front' ? 'wide' : 'round', tail: family === 'front' ? 'narrow' : 'square' };
}
