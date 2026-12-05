// ===== ゲームエンジンの型定義 =====
// エンジンは純粋なデータ (GameState) と、合法手 (Action) の列挙・適用で動く。
// UI・CPU・オンライン対戦サーバーはすべて同じエンジンを共有する。

export type PlayerId = 0 | 1;

export type Attribute = '光' | '闇' | '炎' | '水' | '風' | '地';
export type Race =
  | '戦士族' | '魔法使い族' | '竜族' | '獣族' | '悪魔族' | '天使族'
  | '機械族' | '水族' | '昆虫族' | '植物族' | '岩石族' | '鳥獣族' | 'アンデット族';

export type CardKind = 'monster' | 'spell' | 'trap';
export type SpellType = 'normal' | 'equip' | 'continuous';
export type TrapType = 'normal' | 'continuous';

export type Phase = 'draw' | 'standby' | 'main1' | 'battle' | 'main2' | 'end';

/** 効果の対象の種類 */
export type TargetKind =
  | 'oppMonster'      // 相手フィールドのモンスター
  | 'ownMonster'      // 自分フィールドのモンスター
  | 'anyMonster'      // フィールドのモンスター
  | 'ownFaceUpMonster'
  | 'oppSpellTrap'    // 相手の魔法・罠
  | 'anySpellTrap'    // フィールドの魔法・罠 (自身を除く)
  | 'ownGraveMonster'; // 自分の墓地のモンスター

/** 罠の発動タイミング */
export type TrapTrigger =
  | 'oppAttack'   // 相手モンスターの攻撃宣言時
  | 'oppSummon'   // 相手のモンスター召喚・反転召喚時
  | 'free';       // 自分のメインフェイズ、または上記どちらのタイミングでも

export interface CardInstance {
  uid: number;
  defId: string;
  owner: PlayerId;
}

export interface MonsterSlot {
  card: CardInstance;
  position: 'atk' | 'def';
  faceUp: boolean;
  /** 召喚・セットされたターン */
  summonedTurn: number;
  /** 表示形式を最後に変更したターン */
  positionChangedTurn: number;
  attacksMade: number;
  /** 一時的な攻撃力修正 (ターン終了時に消える) */
  tempAtk: number;
}

export interface SpellTrapSlot {
  card: CardInstance;
  faceUp: boolean;
  setTurn: number;
  /** 装備魔法の装備先 uid */
  equippedTo: number | null;
}

export interface PlayerState {
  name: string;
  lp: number;
  deck: CardInstance[];
  hand: CardInstance[];
  grave: CardInstance[];
  monsters: (MonsterSlot | null)[];
  spellTraps: (SpellTrapSlot | null)[];
  normalSummonUsed: boolean;
}

export type Pending =
  | {
      kind: 'response';
      responder: PlayerId;
      trigger: 'oppAttack' | 'oppSummon';
      /** 攻撃宣言時 */
      attackerUid?: number;
      targetUid?: number | null;
      /** 召喚時 */
      summonedUid?: number;
      /** 攻撃が無効化されたか */
      negated: boolean;
    }
  | {
      kind: 'discard';
      player: PlayerId;
    };

export interface GameState {
  players: [PlayerState, PlayerState];
  turn: number;
  current: PlayerId;
  firstPlayer: PlayerId;
  phase: Phase;
  winner: PlayerId | 'draw' | null;
  pending: Pending | null;
  log: string[];
  rng: number;
  nextUid: number;
}

export type Action =
  | { type: 'summon'; uid: number; tributes: number[] }
  | { type: 'set'; uid: number; tributes: number[] }
  | { type: 'flipSummon'; uid: number }
  | { type: 'changePosition'; uid: number }
  | { type: 'activate'; uid: number; target: number | null }
  | { type: 'setSpellTrap'; uid: number }
  | { type: 'attack'; uid: number; target: number | null }
  | { type: 'nextPhase' }
  | { type: 'pass' }
  | { type: 'discard'; uid: number }
  | { type: 'surrender'; player: PlayerId };

// ===== カード定義 =====

/** 効果解決時に渡されるコンテキスト */
export interface EffectContext {
  state: GameState;
  /** 効果を使ったプレイヤー */
  player: PlayerId;
  /** 効果を発動したカード */
  source: CardInstance;
  /** 選択された対象 (uid) */
  target: number | null;
  /** 応答ウィンドウ中に発動した場合の情報 */
  pending: Pending | null;
}

export interface ActivatedEffect {
  target?: TargetKind;
  /** 対象の追加条件 */
  targetFilter?: (ctx: EffectContext, targetUid: number) => boolean;
  /** 発動条件 */
  condition?: (ctx: EffectContext) => boolean;
  resolve: (ctx: EffectContext) => void;
}

export interface StatMod {
  atk: number;
  def: number;
}

interface CardDefBase {
  id: string;
  name: string;
  kind: CardKind;
  /** 収録セットID */
  set: string;
  text: string;
  /** カード絵の代わりに表示するシンボル */
  art?: string;
}

export interface MonsterDef extends CardDefBase {
  kind: 'monster';
  level: number;
  atk: number;
  def: number;
  attribute: Attribute;
  race: Race;
  monsterType: 'normal' | 'effect';
  /** リバース効果 (表になったとき) */
  onFlip?: (ctx: EffectContext) => void;
  /** 召喚・反転召喚に成功したとき */
  onSummon?: (ctx: EffectContext) => void;
  /** 戦闘で破壊され墓地へ送られたとき */
  onBattleDestroyed?: (ctx: EffectContext) => void;
  /** 相手モンスターを戦闘で破壊したとき */
  onDestroyByBattle?: (ctx: EffectContext) => void;
  /** 自身の攻撃力・守備力の常時修正 */
  selfMod?: (state: GameState, slot: MonsterSlot, controller: PlayerId) => StatMod;
  /** 直接攻撃できる */
  directAttacker?: boolean;
  /** このカードは攻撃できない */
  cannotAttack?: boolean;
  /** 1ターンに2回攻撃できる */
  doubleAttack?: boolean;
  /** 戦闘では破壊されない */
  battleIndestructible?: boolean;
}

export interface SpellDef extends CardDefBase {
  kind: 'spell';
  spellType: SpellType;
  effect?: ActivatedEffect;
  /** 装備魔法：装備モンスターの修正値 */
  equipMod?: (state: GameState, equipped: MonsterSlot) => StatMod;
  /** 永続魔法：フィールドのモンスターへの修正 */
  fieldMod?: (state: GameState, slot: MonsterSlot, controller: PlayerId, cardController: PlayerId) => StatMod;
  /** 永続魔法：自分のスタンバイフェイズの処理 */
  onStandby?: (ctx: EffectContext) => void;
}

export interface TrapDef extends CardDefBase {
  kind: 'trap';
  trapType: TrapType;
  trigger: TrapTrigger;
  effect: ActivatedEffect;
  /** 永続罠：フィールドのモンスターへの修正 */
  fieldMod?: (state: GameState, slot: MonsterSlot, controller: PlayerId, cardController: PlayerId) => StatMod;
  /** 永続罠：相手モンスターは攻撃できない等 */
  preventsAttack?: (state: GameState, attacker: MonsterSlot, cardController: PlayerId) => boolean;
}

export type CardDef = MonsterDef | SpellDef | TrapDef;

export interface CardSet {
  id: string;
  name: string;
  /** 発売順 (環境の時系列) */
  order: number;
  description: string;
  cards: CardDef[];
}

export interface Format {
  id: string;
  name: string;
  description: string;
  sets: string[];
  /** 制限: カードID -> 最大枚数 (0=禁止) */
  limits: Record<string, number>;
}
