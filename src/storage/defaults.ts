import type { AppData, MachineBuild, Part, PartCategory, PartMaterial, PartSpec, RegulationSet } from '../types';
import { SCHEMA_VERSION } from '../types';
import { newId } from '../logic/id';
import { emptySlots } from '../logic/parts';
import { TAMIYA_CATALOG } from './tamiyaCatalog';

const NOW = () => new Date().toISOString();

const KIT_MEMO = 'キット付属品の目安データです（実物に合わせて編集してください）';

function kit(
  name: string,
  category: PartCategory,
  weightG: number | null,
  spec: PartSpec,
  material: PartMaterial = '',
): Part {
  return {
    id: newId(),
    name,
    category,
    material,
    ownedQty: 0,
    unitPrice: null,
    weightG,
    spec,
    memo: KIT_MEMO,
    itemNo: null,
    builtin: true,
    updatedAt: NOW(),
  };
}

/**
 * キット付属品など、タミヤのパーツカタログにないものの目安データ。
 * 重量・寸法・電圧はいずれも目安の値。
 */
export function kitParts(): Part[] {
  return [
    kit('キット標準シャーシ（目安）', 'シャーシ', 40, { kind: 'chassis', lengthMm: 150, heightMm: 45, groundClearanceMm: 2 }, 'プラ'),
    kit('キット標準ギヤ 4:1（目安）', 'ギア', 3, { kind: 'gear', ratio: 4.0 }, 'プラ'),
    kit('キット標準ギヤ 4.2:1（目安）', 'ギア', 3, { kind: 'gear', ratio: 4.2 }, 'プラ'),
    kit('キット標準タイヤ 26mm（目安・4本）', 'タイヤ', 14, { kind: 'tire', diameterMm: 26 }, 'ゴム'),
    kit('アルカリ電池（2本）', '電池', 46, { kind: 'battery', voltage: 2.8 }),
    kit('ニッケル水素電池（2本）', '電池', 54, { kind: 'battery', voltage: 2.6 }),
    kit('キット標準ローラー 13mm（目安）', 'ローラー', 1.5, { kind: 'roller', diameterMm: 13 }, 'プラ'),
    kit('キット標準フロントステー（取付幅85mm・目安）', 'ステー', 4, { kind: 'stay', mountWidthMm: 85 }, 'プラ'),
    kit('キット標準リヤステー（取付幅85mm・目安）', 'ステー', 4, { kind: 'stay', mountWidthMm: 85 }, 'プラ'),
    kit('キット標準ボディ（目安）', 'ボディ', 12, { kind: 'none' }, 'プラ'),
  ];
}

/** タミヤ公式のパーツ一覧から作ったパーツ（全て「持ってない」で始まる） */
export function catalogParts(): Part[] {
  const now = NOW();
  return TAMIYA_CATALOG.map((c) => ({
    id: newId(),
    name: c.name,
    category: c.category,
    material: c.material,
    ownedQty: 0,
    unitPrice: c.price,
    weightG: c.weightG,
    spec: structuredClone(c.spec),
    memo: c.memo,
    itemNo: c.itemNo,
    builtin: true,
    updatedAt: now,
  }));
}

export function defaultParts(): Part[] {
  return [...kitParts(), ...catalogParts()];
}

/** タミヤ製品ページのURL */
export function tamiyaProductUrl(itemNo: string): string {
  return `https://www.tamiya.com/japan/products/${encodeURIComponent(itemNo)}/index.html`;
}

/** v2 までの仮データにあったモーター名（移行時の判定用） */
export const LEGACY_BUILTIN_MOTOR_NAMES = [
  'ノーマルモーター',
  'トルクチューン2',
  'アトミックチューン2',
  'レブチューン2',
  'ハイパーダッシュ3',
  'マッハダッシュPRO',
];

const DEFAULT_BATTERY_NAMES = ['アルカリ電池（2本）', 'ニッケル水素電池（2本）'];

/** 初期値は仮の値。必ず公式の最新競技規則で確認すること */
export function defaultRegulationSet(motorNames: string[], name = '公式大会用（仮）'): RegulationSet {
  return {
    id: newId(),
    name,
    limits: {
      lengthMm: { min: null, max: 165 },
      widthMm: { min: null, max: 105 },
      heightMm: { min: null, max: 70 },
      groundClearanceMm: { min: 1, max: null },
      weightG: { min: 90, max: null },
      rollerCount: { min: null, max: 6 },
    },
    allowedMotors: [...new Set(motorNames)],
    allowedBatteries: [...DEFAULT_BATTERY_NAMES],
  };
}

export function emptyBuild(name: string): MachineBuild {
  return {
    id: newId(),
    name,
    slots: emptySlots(),
    extraWeightG: 0,
    overrides: { lengthMm: null, widthMm: null, heightMm: null, groundClearanceMm: null },
    memo: '',
  };
}

/** サンプル構成で使うパーツ（キット付属品は名前、カタログ品は品番で指定） */
export const SAMPLE_ITEMS = {
  hyperDash3: '15477',
  torqueTune2: '15484',
  superSpeedGear: '15132',
  roller19: '15404',
  massDamper: '15392',
  brakeSponge: '15441',
} as const;

/** サンプル構成2つ（比較のお試し用） */
export function sampleBuilds(parts: Part[]): [MachineBuild, MachineBuild] {
  const byName = (name: string) => parts.find((x) => x.name === name)?.id ?? null;
  const byItem = (item: string) => parts.find((x) => x.itemNo === item)?.id ?? null;
  const list = (...ids: (string | null)[]) => ids.filter((x): x is string => x !== null);
  const base = emptyBuild('サンプル：ノーマル');
  base.slots = {
    chassis: byName('キット標準シャーシ（目安）'),
    motor: byItem(SAMPLE_ITEMS.torqueTune2),
    gear: byName('キット標準ギヤ 4:1（目安）'),
    tire: byName('キット標準タイヤ 26mm（目安・4本）'),
    battery: byName('アルカリ電池（2本）'),
    frontStay: byName('キット標準フロントステー（取付幅85mm・目安）'),
    rearStay: byName('キット標準リヤステー（取付幅85mm・目安）'),
    frontRollers: list(byName('キット標準ローラー 13mm（目安）')),
    rearRollers: list(byName('キット標準ローラー 13mm（目安）')),
    others: list(byName('キット標準ボディ（目安）')),
  };
  base.extraWeightG = 5;
  const tuned: MachineBuild = {
    ...structuredClone(base),
    id: newId(),
    name: 'サンプル：ストレート仕様',
    slots: {
      ...structuredClone(base.slots),
      motor: byItem(SAMPLE_ITEMS.hyperDash3),
      gear: byItem(SAMPLE_ITEMS.superSpeedGear),
      frontRollers: list(byItem(SAMPLE_ITEMS.roller19)),
      rearRollers: list(byItem(SAMPLE_ITEMS.roller19), byItem(SAMPLE_ITEMS.roller19)),
      others: list(byName('キット標準ボディ（目安）'), byItem(SAMPLE_ITEMS.massDamper), byItem(SAMPLE_ITEMS.brakeSponge)),
    },
  };
  return [base, tuned];
}

export const DEFAULT_RPM_SETTINGS = { multiplier: 1, durationSec: 3 };

export function createDefaultData(): AppData {
  const parts = defaultParts();
  const motorNames = parts.filter((x) => x.category === 'モーター').map((x) => x.name);
  const reg = defaultRegulationSet(motorNames);
  const [base, tuned] = sampleBuilds(parts);
  return {
    schemaVersion: SCHEMA_VERSION,
    parts,
    builds: [base, tuned],
    editingBuildId: tuned.id,
    baseBuildId: base.id,
    regulationSets: [reg],
    activeRegulationSetId: reg.id,
    rpmMeasurements: [],
    rpmSettings: { ...DEFAULT_RPM_SETTINGS },
  };
}
