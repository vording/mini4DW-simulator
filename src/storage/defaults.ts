import type { AppData, MachineSpec, RegulationSet, SpeedCondition } from '../types';
import { SCHEMA_VERSION } from '../types';
import { newId } from '../logic/id';

/** 回転数は目安の仮の値。実測値やカタログ値に編集して使う想定 */
export function defaultMotors() {
  return [
    { id: newId(), name: 'ノーマルモーター', rpm: 12000 },
    { id: newId(), name: 'トルクチューン2', rpm: 14000 },
    { id: newId(), name: 'アトミックチューン2', rpm: 15000 },
    { id: newId(), name: 'レブチューン2', rpm: 16000 },
    { id: newId(), name: 'ハイパーダッシュ3', rpm: 19000 },
    { id: newId(), name: 'マッハダッシュPRO', rpm: 21000 },
  ];
}

export function defaultGearRatios() {
  return [3.5, 3.7, 4.0, 4.2].map((ratio) => ({ id: newId(), ratio }));
}

export function emptyCondition(label: string): SpeedCondition {
  return { id: newId(), label, motorId: null, rpm: '', gearRatio: '', tireDiameterMm: '' };
}

const DEFAULT_MOTOR_NAMES = defaultMotors().map((m) => m.name);
const DEFAULT_BATTERIES = ['アルカリ電池', 'ニッケル水素電池（ネオチャンプ）'];

/** 初期値は仮の値。必ず公式の最新競技規則で確認すること */
export function defaultRegulationSet(name = '公式大会用（仮）'): RegulationSet {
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
    allowedMotors: [...DEFAULT_MOTOR_NAMES],
    allowedBatteries: [...DEFAULT_BATTERIES],
  };
}

export function emptyMachineSpec(): MachineSpec {
  return {
    values: { lengthMm: '', widthMm: '', heightMm: '', groundClearanceMm: '', weightG: '', rollerCount: '' },
    motor: '',
    battery: '',
  };
}

export function createDefaultData(): AppData {
  const reg = defaultRegulationSet();
  return {
    schemaVersion: SCHEMA_VERSION,
    motors: defaultMotors(),
    gearRatios: defaultGearRatios(),
    speedConditions: [emptyCondition('A'), emptyCondition('B')],
    regulationSets: [reg],
    activeRegulationSetId: reg.id,
    machineSpec: emptyMachineSpec(),
    parts: [],
  };
}
