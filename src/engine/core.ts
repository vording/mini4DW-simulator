import { getDef } from './registry';
import type {
  CardInstance, GameState, MonsterDef, MonsterSlot, PlayerId, SpellTrapSlot, StatMod,
} from './types';

// ===== 状態操作の共通ヘルパー (カード効果からも使う) =====

export const MAX_ZONES = 5;
export const START_LP = 8000;
export const START_HAND = 5;
export const HAND_LIMIT = 6;

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

export function log(state: GameState, msg: string): void {
  state.log.push(msg);
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
}

/** 決定論的乱数 (mulberry32)。オンライン対戦でも同じ結果になる */
export function random(state: GameState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffle<T>(state: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

export function cardName(c: CardInstance): string {
  return getDef(c.defId).name;
}

// ----- 検索 -----

export interface MonsterLoc {
  player: PlayerId;
  zone: number;
  slot: MonsterSlot;
}

export interface SpellTrapLoc {
  player: PlayerId;
  zone: number;
  slot: SpellTrapSlot;
}

export function findMonster(state: GameState, uid: number): MonsterLoc | null {
  for (const p of [0, 1] as PlayerId[]) {
    const zone = state.players[p].monsters.findIndex((m) => m?.card.uid === uid);
    if (zone >= 0) return { player: p, zone, slot: state.players[p].monsters[zone]! };
  }
  return null;
}

export function findSpellTrap(state: GameState, uid: number): SpellTrapLoc | null {
  for (const p of [0, 1] as PlayerId[]) {
    const zone = state.players[p].spellTraps.findIndex((s) => s?.card.uid === uid);
    if (zone >= 0) return { player: p, zone, slot: state.players[p].spellTraps[zone]! };
  }
  return null;
}

export function monstersOf(state: GameState, p: PlayerId): MonsterSlot[] {
  return state.players[p].monsters.filter((m): m is MonsterSlot => m !== null);
}

export function spellTrapsOf(state: GameState, p: PlayerId): SpellTrapSlot[] {
  return state.players[p].spellTraps.filter((s): s is SpellTrapSlot => s !== null);
}

export function freeMonsterZone(state: GameState, p: PlayerId): number {
  return state.players[p].monsters.findIndex((m) => m === null);
}

export function freeSpellTrapZone(state: GameState, p: PlayerId): number {
  return state.players[p].spellTraps.findIndex((s) => s === null);
}

export function monsterDef(slot: MonsterSlot): MonsterDef {
  return getDef(slot.card.defId) as MonsterDef;
}

// ----- ステータス計算 -----

export function stats(state: GameState, slot: MonsterSlot): StatMod {
  const def = monsterDef(slot);
  let atk = def.atk;
  let dfn = def.def;
  if (!slot.faceUp) return { atk, def: dfn };
  const loc = findMonster(state, slot.card.uid);
  const controller = loc ? loc.player : slot.card.owner;
  if (def.selfMod) {
    const m = def.selfMod(state, slot, controller);
    atk += m.atk;
    dfn += m.def;
  }
  for (const p of [0, 1] as PlayerId[]) {
    for (const st of spellTrapsOf(state, p)) {
      if (!st.faceUp) continue;
      const sd = getDef(st.card.defId);
      if (sd.kind === 'spell' && sd.spellType === 'equip' && st.equippedTo === slot.card.uid && sd.equipMod) {
        const m = sd.equipMod(state, slot);
        atk += m.atk;
        dfn += m.def;
      }
      if ((sd.kind === 'spell' || sd.kind === 'trap') && sd.fieldMod) {
        const m = sd.fieldMod(state, slot, controller, p);
        atk += m.atk;
        dfn += m.def;
      }
    }
  }
  atk += slot.tempAtk;
  return { atk: Math.max(0, atk), def: Math.max(0, dfn) };
}

// ----- ゾーン移動 -----

export function sendToGrave(state: GameState, card: CardInstance): void {
  state.players[card.owner].grave.push(card);
}

/** フィールドのモンスターを墓地へ。装備カードも一緒に墓地へ送る */
export function destroyMonster(state: GameState, uid: number, reason = '破壊'): boolean {
  const loc = findMonster(state, uid);
  if (!loc) return false;
  state.players[loc.player].monsters[loc.zone] = null;
  sendToGrave(state, loc.slot.card);
  log(state, `${cardName(loc.slot.card)} が${reason}された`);
  // 装備魔法を墓地へ
  for (const p of [0, 1] as PlayerId[]) {
    state.players[p].spellTraps.forEach((st, i) => {
      if (st && st.equippedTo === uid) {
        state.players[p].spellTraps[i] = null;
        sendToGrave(state, st.card);
        log(state, `${cardName(st.card)} が墓地へ送られた`);
      }
    });
  }
  return true;
}

export function destroySpellTrap(state: GameState, uid: number): boolean {
  const loc = findSpellTrap(state, uid);
  if (!loc) return false;
  state.players[loc.player].spellTraps[loc.zone] = null;
  sendToGrave(state, loc.slot.card);
  log(state, `${cardName(loc.slot.card)} が破壊された`);
  return true;
}

/** モンスターを持ち主の手札に戻す */
export function bounceMonster(state: GameState, uid: number): boolean {
  const loc = findMonster(state, uid);
  if (!loc) return false;
  state.players[loc.player].monsters[loc.zone] = null;
  state.players[loc.slot.card.owner].hand.push(loc.slot.card);
  log(state, `${cardName(loc.slot.card)} が手札に戻った`);
  for (const p of [0, 1] as PlayerId[]) {
    state.players[p].spellTraps.forEach((st, i) => {
      if (st && st.equippedTo === uid) {
        state.players[p].spellTraps[i] = null;
        sendToGrave(state, st.card);
      }
    });
  }
  return true;
}

export function draw(state: GameState, p: PlayerId, n = 1): void {
  for (let i = 0; i < n; i++) {
    const c = state.players[p].deck.pop();
    if (!c) {
      log(state, `${state.players[p].name} はデッキからカードを引けない！`);
      setWinner(state, other(p));
      return;
    }
    state.players[p].hand.push(c);
  }
}

export function damage(state: GameState, p: PlayerId, amount: number): void {
  if (amount <= 0) return;
  state.players[p].lp = Math.max(0, state.players[p].lp - amount);
  log(state, `${state.players[p].name} に ${amount} ダメージ (LP ${state.players[p].lp})`);
  if (state.players[p].lp <= 0) setWinner(state, other(p));
}

export function heal(state: GameState, p: PlayerId, amount: number): void {
  state.players[p].lp += amount;
  log(state, `${state.players[p].name} は ${amount} LP回復 (LP ${state.players[p].lp})`);
}

export function setWinner(state: GameState, p: PlayerId): void {
  if (state.winner !== null) return;
  state.winner = p;
  log(state, `★ ${state.players[p].name} の勝利！`);
}

/** モンスターをフィールドに特殊召喚する (墓地蘇生など) */
export function specialSummon(state: GameState, p: PlayerId, card: CardInstance, position: 'atk' | 'def' = 'atk'): boolean {
  const zone = freeMonsterZone(state, p);
  if (zone < 0) return false;
  state.players[p].monsters[zone] = {
    card, position, faceUp: true, summonedTurn: state.turn,
    positionChangedTurn: state.turn, attacksMade: 0, tempAtk: 0,
  };
  log(state, `${state.players[p].name} は ${cardName(card)} を特殊召喚`);
  return true;
}

/** 墓地から指定カードを取り除く */
export function takeFromGrave(state: GameState, uid: number): CardInstance | null {
  for (const p of [0, 1] as PlayerId[]) {
    const g = state.players[p].grave;
    const i = g.findIndex((c) => c.uid === uid);
    if (i >= 0) return g.splice(i, 1)[0];
  }
  return null;
}

/** 表側攻撃力の最も高い相手モンスター */
export function strongestMonster(state: GameState, p: PlayerId): MonsterSlot | null {
  let best: MonsterSlot | null = null;
  for (const m of monstersOf(state, p)) {
    if (!best || stats(state, m).atk > stats(state, best).atk) best = m;
  }
  return best;
}
