import type { AppData, MachineBuild, Part, PartCategory, PartMaterial, PartSpec, RegulationSet } from '../types';
import { SCHEMA_VERSION } from '../types';
import { newId } from '../logic/id';
import { emptySlots } from '../logic/parts';

const NOW = () => new Date().toISOString();

function p(
  name: string,
  category: PartCategory,
  weightG: number | null,
  spec: PartSpec,
  extra: { material?: PartMaterial; unitPrice?: number | null } = {},
): Part {
  return {
    id: newId(),
    name,
    category,
    material: extra.material ?? '',
    ownedQty: 0,
    unitPrice: extra.unitPrice ?? null,
    weightG,
    spec,
    memo: '仮データ（実物に合わせて編集してください）',
    builtin: true,
    updatedAt: NOW(),
  };
}

/**
 * 仮のパーツデータ。重量・回転数・トルク・寸法はいずれも目安の仮の値。
 * 全パーツ「持ってない」（所持数 0）で始まる。
 */
export function defaultParts(): Part[] {
  return [
    p('シャーシA（仮）', 'シャーシ', 40, { kind: 'chassis', lengthMm: 150, heightMm: 45, groundClearanceMm: 2 }, { material: 'プラ' }),
    p('シャーシB（仮）', 'シャーシ', 36, { kind: 'chassis', lengthMm: 145, heightMm: 42, groundClearanceMm: 2 }, { material: 'プラ' }),

    p('ノーマルモーター', 'モーター', 18, { kind: 'motor', rpm: 12000, stallTorqueMNm: 3.0 }),
    p('トルクチューン2', 'モーター', 18, { kind: 'motor', rpm: 14000, stallTorqueMNm: 6.0 }),
    p('アトミックチューン2', 'モーター', 18, { kind: 'motor', rpm: 15000, stallTorqueMNm: 5.2 }),
    p('レブチューン2', 'モーター', 18, { kind: 'motor', rpm: 16000, stallTorqueMNm: 4.2 }),
    p('ハイパーダッシュ3', 'モーター', 18, { kind: 'motor', rpm: 19000, stallTorqueMNm: 6.0 }),
    p('マッハダッシュPRO', 'モーター', 18, { kind: 'motor', rpm: 21000, stallTorqueMNm: 6.4 }),

    p('ギア 3.5:1', 'ギア', 3, { kind: 'gear', ratio: 3.5 }),
    p('ギア 3.7:1', 'ギア', 3, { kind: 'gear', ratio: 3.7 }),
    p('ギア 4:1', 'ギア', 3, { kind: 'gear', ratio: 4.0 }),
    p('ギア 4.2:1', 'ギア', 3, { kind: 'gear', ratio: 4.2 }),

    p('小径タイヤ 24mm（4本）', 'タイヤ', 12, { kind: 'tire', diameterMm: 24 }, { material: 'ゴム' }),
    p('中径タイヤ 26mm（4本）', 'タイヤ', 14, { kind: 'tire', diameterMm: 26 }, { material: 'ゴム' }),
    p('大径タイヤ 31mm（4本）', 'タイヤ', 18, { kind: 'tire', diameterMm: 31 }, { material: 'ゴム' }),

    p('アルカリ電池（2本）', '電池', 46, { kind: 'battery', voltage: 2.8 }),
    p('ニッケル水素電池（2本）', '電池', 54, { kind: 'battery', voltage: 2.6 }),

    p('13mmローラー', 'ローラー', 1.5, { kind: 'roller', diameterMm: 13 }, { material: 'プラ' }),
    p('17mmローラー', 'ローラー', 2, { kind: 'roller', diameterMm: 17 }, { material: 'アルミ' }),
    p('19mmローラー', 'ローラー', 2.5, { kind: 'roller', diameterMm: 19 }, { material: 'アルミ' }),

    p('フロントステー（取付幅85mm）', 'ステー', 4, { kind: 'stay', mountWidthMm: 85 }, { material: 'FRP' }),
    p('リヤステー（取付幅85mm）', 'ステー', 4, { kind: 'stay', mountWidthMm: 85 }, { material: 'FRP' }),
    p('ワイドステー（取付幅88mm）', 'ステー', 5, { kind: 'stay', mountWidthMm: 88 }, { material: 'カーボン' }),

    p('マスダンパー（小）', 'マスダンパー', 5, { kind: 'none' }, { material: 'ステンレス' }),
    p('マスダンパー（大）', 'マスダンパー', 10, { kind: 'none' }, { material: 'ステンレス' }),
    p('ブレーキスポンジ', 'ブレーキ', 1, { kind: 'none' }, { material: 'ゴム' }),
    p('ボディ（仮）', 'ボディ', 12, { kind: 'none' }, { material: 'プラ' }),
  ];
}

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
    allowedMotors: [...motorNames],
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

/** 仮データを使ったサンプル構成2つ（比較のお試し用） */
function sampleBuilds(parts: Part[]): [MachineBuild, MachineBuild] {
  const id = (name: string) => parts.find((x) => x.name === name)?.id ?? null;
  const base = emptyBuild('サンプル：ノーマル');
  base.slots = {
    chassis: id('シャーシA（仮）'),
    motor: id('トルクチューン2'),
    gear: id('ギア 4:1'),
    tire: id('中径タイヤ 26mm（4本）'),
    battery: id('アルカリ電池（2本）'),
    frontStay: id('フロントステー（取付幅85mm）'),
    rearStay: id('リヤステー（取付幅85mm）'),
    frontRollers: [id('13mmローラー')!],
    rearRollers: [id('13mmローラー')!],
    others: [id('ボディ（仮）')!],
  };
  base.extraWeightG = 5;
  const tuned: MachineBuild = {
    ...structuredClone(base),
    id: newId(),
    name: 'サンプル：ストレート仕様',
    slots: {
      ...structuredClone(base.slots),
      motor: id('ハイパーダッシュ3'),
      gear: id('ギア 3.5:1'),
      frontRollers: [id('19mmローラー')!],
      rearRollers: [id('19mmローラー')!, id('19mmローラー')!],
      others: [id('ボディ（仮）')!, id('マスダンパー（小）')!, id('ブレーキスポンジ')!],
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
