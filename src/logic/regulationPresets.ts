import type { Part, RegulationSet } from '../types';
import { NUMERIC_SPEC_KEYS } from '../types';
import { newId } from './id';
import { defaultRegulationSet } from '../storage/defaults';

/** レギュレーションのテンプレート（車検パネル・設定画面から選んで追加できる） */
export interface RegulationTemplate {
  name: string;
  description: string;
  create: (parts: Part[]) => RegulationSet;
}

const motorNames = (parts: Part[], filter: (name: string) => boolean = () => true) =>
  parts.filter((p) => p.category === 'モーター' && filter(p.name)).map((p) => p.name);
const batteryNames = (parts: Part[]) => parts.filter((p) => p.category === '電池').map((p) => p.name);

const official = (parts: Part[], name: string, motors: string[]): RegulationSet => ({
  ...defaultRegulationSet(motors, name),
  id: newId(),
  allowedBatteries: batteryNames(parts),
});

const TUNE = /^(ノーマルモーター|トルクチューン2|レブチューン2|アトミックチューン2)/;

export const REGULATION_TEMPLATES: RegulationTemplate[] = [
  {
    name: '公認競技会規則',
    description: 'タミヤ公認競技会の規則を参考にした値（全幅105mm・全長165mm・全高70mm以下、最低地上高1mm・重量90g以上、タイヤ外径22〜35mm・幅8〜26mm）。',
    create: (parts) => official(parts, '公認競技会規則', motorNames(parts)),
  },
  {
    name: 'ストッククラス',
    description: '寸法などは公認競技会規則と共通。シャーシの肉抜き・加工の禁止やマスダンパーの取り付け範囲など、改造の制限はアプリでは判定しません。',
    create: (parts) => official(parts, 'ストッククラス', motorNames(parts)),
  },
  {
    name: 'B-MAX GP',
    description:
      'Basic-MAX GP 競技会規則（ver5.0・2026年6月施行）の例。タミヤの公認競技会規則に、加工の禁止（基本はポン付け）などの独自の制限を加えたもの。モーターはタミヤの規則で使えるものすべて（主催者が制限する場合あり）。加工・摩耗の制限はアプリでは判定しません。',
    create: (parts) => official(parts, 'B-MAX GP', motorNames(parts)),
  },
  {
    name: 'チューン系モーター限定',
    description: 'ショップレースなどでよくある、ノーマル・トルクチューン2・レブチューン2・アトミックチューン2（PRO含む）だけ使えるクラスの例。',
    create: (parts) => official(parts, 'チューン系モーター限定', motorNames(parts, (n) => TUNE.test(n))),
  },
  {
    name: 'ノーマルモーター限定',
    description: 'キット付属のノーマルモーターだけ使えるクラスの例。寸法などは公認競技会規則と共通。',
    create: (parts) => official(parts, 'ノーマルモーター限定', motorNames(parts, (n) => n.startsWith('ノーマルモーター'))),
  },
  {
    name: '制限なし',
    description: '寸法・重量などの規定をすべて外し、どのモーター・電池も使えるセット。家での走行や比較用。',
    create: (parts) => {
      const set = official(parts, '制限なし', motorNames(parts));
      for (const k of NUMERIC_SPEC_KEYS) set.limits[k] = { min: null, max: null };
      return set;
    },
  },
];

export function findTemplate(name: string): RegulationTemplate | undefined {
  return REGULATION_TEMPLATES.find((t) => t.name === name);
}
