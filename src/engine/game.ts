import {
  HAND_LIMIT, MAX_ZONES, START_HAND, START_LP, cardName, damage, destroyMonster, draw,
  findMonster, findSpellTrap, freeMonsterZone, freeSpellTrapZone, log, monsterDef,
  monstersOf, other, random, sendToGrave, shuffle, spellTrapsOf, stats,
} from './core';
import { getDef } from './registry';
import type {
  Action, ActivatedEffect, CardInstance, EffectContext, GameState, MonsterSlot,
  Pending, PlayerId, TargetKind,
} from './types';

// ===== ゲームの生成 =====

export interface PlayerSetup {
  name: string;
  deck: string[]; // カードIDの配列
}

export function createGame(p0: PlayerSetup, p1: PlayerSetup, seed: number, firstPlayer?: PlayerId): GameState {
  const state: GameState = {
    players: [emptyPlayer(p0.name), emptyPlayer(p1.name)],
    turn: 1,
    current: 0,
    firstPlayer: 0,
    phase: 'main1',
    winner: null,
    pending: null,
    log: [],
    rng: seed >>> 0,
    nextUid: 1,
  };
  ([p0, p1] as PlayerSetup[]).forEach((setup, i) => {
    const p = i as PlayerId;
    state.players[p].deck = setup.deck.map((defId) => ({ uid: state.nextUid++, defId, owner: p }));
    shuffle(state, state.players[p].deck);
  });
  const first: PlayerId = firstPlayer ?? (random(state) < 0.5 ? 0 : 1);
  state.firstPlayer = first;
  state.current = first;
  log(state, `デュエル開始！ 先攻は ${state.players[first].name}`);
  draw(state, 0, START_HAND);
  draw(state, 1, START_HAND);
  log(state, `--- ターン1 (${state.players[first].name}) ---`);
  state.phase = 'main1';
  return state;
}

function emptyPlayer(name: string) {
  return {
    name,
    lp: START_LP,
    deck: [] as CardInstance[],
    hand: [] as CardInstance[],
    grave: [] as CardInstance[],
    monsters: Array(MAX_ZONES).fill(null),
    spellTraps: Array(MAX_ZONES).fill(null),
    normalSummonUsed: false,
  };
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

/** 今、行動を選ぶべきプレイヤー */
export function actingPlayer(state: GameState): PlayerId {
  if (state.pending?.kind === 'response') return state.pending.responder;
  if (state.pending?.kind === 'discard') return state.pending.player;
  return state.current;
}

// ===== 合法手の列挙 =====

export function tributesNeeded(level: number): number {
  if (level >= 7) return 2;
  if (level >= 5) return 1;
  return 0;
}

function combinations<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  arr.forEach((x, i) => {
    for (const rest of combinations(arr.slice(i + 1), k - 1)) out.push([x, ...rest]);
  });
  return out;
}

export function legalActions(state: GameState, player: PlayerId): Action[] {
  if (state.winner !== null) return [];
  if (actingPlayer(state) !== player) return [];
  const pend = state.pending;

  if (pend?.kind === 'discard') {
    return state.players[player].hand.map((c) => ({ type: 'discard', uid: c.uid }) as Action);
  }

  if (pend?.kind === 'response') {
    const actions: Action[] = [{ type: 'pass' }];
    for (const st of spellTrapsOf(state, player)) {
      const def = getDef(st.card.defId);
      if (def.kind !== 'trap' || st.faceUp || st.setTurn >= state.turn) continue;
      if (def.trigger !== pend.trigger && def.trigger !== 'free') continue;
      actions.push(...activationActions(state, player, st.card, def.effect, pend));
    }
    return actions;
  }

  const actions: Action[] = [];
  const me = state.players[player];
  const isMain = state.phase === 'main1' || state.phase === 'main2';

  if (isMain) {
    // 通常召喚・セット
    if (!me.normalSummonUsed) {
      const myMonsters = monstersOf(state, player);
      for (const c of me.hand) {
        const def = getDef(c.defId);
        if (def.kind !== 'monster') continue;
        const need = tributesNeeded(def.level);
        if (need === 0) {
          if (freeMonsterZone(state, player) >= 0) {
            actions.push({ type: 'summon', uid: c.uid, tributes: [] });
            actions.push({ type: 'set', uid: c.uid, tributes: [] });
          }
        } else if (myMonsters.length >= need) {
          for (const combo of combinations(myMonsters.map((m) => m.card.uid), need)) {
            actions.push({ type: 'summon', uid: c.uid, tributes: combo });
            actions.push({ type: 'set', uid: c.uid, tributes: combo });
          }
        }
      }
    }
    // 反転召喚・表示形式変更
    for (const m of monstersOf(state, player)) {
      if (m.summonedTurn === state.turn || m.positionChangedTurn === state.turn) continue;
      if (!m.faceUp) actions.push({ type: 'flipSummon', uid: m.card.uid });
      else if (m.attacksMade === 0) actions.push({ type: 'changePosition', uid: m.card.uid });
    }
    // 手札の魔法・罠
    const stFree = freeSpellTrapZone(state, player) >= 0;
    for (const c of me.hand) {
      const def = getDef(c.defId);
      if (def.kind === 'spell') {
        if (stFree) {
          actions.push(...spellActivationActions(state, player, c));
          actions.push({ type: 'setSpellTrap', uid: c.uid });
        }
      } else if (def.kind === 'trap') {
        if (stFree) actions.push({ type: 'setSpellTrap', uid: c.uid });
      }
    }
    // セットされた魔法・罠の発動
    for (const st of spellTrapsOf(state, player)) {
      if (st.faceUp) continue;
      const def = getDef(st.card.defId);
      if (def.kind === 'spell') {
        actions.push(...spellActivationActions(state, player, st.card));
      } else if (def.kind === 'trap' && def.trigger === 'free' && st.setTurn < state.turn) {
        actions.push(...activationActions(state, player, st.card, def.effect, null));
      }
    }
  }

  if (state.phase === 'battle') {
    const opp = other(player);
    const oppMonsters = monstersOf(state, opp);
    for (const m of monstersOf(state, player)) {
      if (!canAttack(state, m, player)) continue;
      const def = monsterDef(m);
      for (const t of oppMonsters) actions.push({ type: 'attack', uid: m.card.uid, target: t.card.uid });
      if (oppMonsters.length === 0 || def.directAttacker) {
        actions.push({ type: 'attack', uid: m.card.uid, target: null });
      }
    }
  }

  actions.push({ type: 'nextPhase' });
  return actions;
}

export function canAttack(state: GameState, m: MonsterSlot, controller: PlayerId): boolean {
  if (!m.faceUp || m.position !== 'atk') return false;
  const def = monsterDef(m);
  if (def.cannotAttack) return false;
  const maxAttacks = def.doubleAttack ? 2 : 1;
  if (m.attacksMade >= maxAttacks) return false;
  // 永続罠による攻撃制限
  const opp = other(controller);
  for (const st of spellTrapsOf(state, opp)) {
    if (!st.faceUp) continue;
    const sd = getDef(st.card.defId);
    if (sd.kind === 'trap' && sd.preventsAttack?.(state, m, opp)) return false;
  }
  return true;
}

function spellActivationActions(state: GameState, player: PlayerId, card: CardInstance): Action[] {
  const def = getDef(card.defId);
  if (def.kind !== 'spell') return [];
  if (def.spellType === 'equip') {
    // 装備魔法：表側モンスターを対象にとる
    const targets = [...monstersOf(state, player), ...monstersOf(state, other(player))].filter((m) => m.faceUp);
    const eff = def.effect;
    return targets
      .filter((t) => !eff?.targetFilter || eff.targetFilter(ctxFor(state, player, card, t.card.uid, null), t.card.uid))
      .map((t) => ({ type: 'activate', uid: card.uid, target: t.card.uid }) as Action);
  }
  if (def.spellType === 'continuous' && !def.effect) {
    return [{ type: 'activate', uid: card.uid, target: null }];
  }
  if (!def.effect) return [];
  return activationActions(state, player, card, def.effect, null);
}

function ctxFor(state: GameState, player: PlayerId, source: CardInstance, target: number | null, pending: Pending | null): EffectContext {
  return { state, player, source, target, pending };
}

function activationActions(state: GameState, player: PlayerId, card: CardInstance, eff: ActivatedEffect, pending: Pending | null): Action[] {
  const base = ctxFor(state, player, card, null, pending);
  if (eff.condition && !eff.condition(base)) return [];
  if (!eff.target) return [{ type: 'activate', uid: card.uid, target: null }];
  return candidateTargets(state, player, eff.target, card.uid)
    .filter((uid) => !eff.targetFilter || eff.targetFilter({ ...base, target: uid }, uid))
    .map((uid) => ({ type: 'activate', uid: card.uid, target: uid }) as Action);
}

export function candidateTargets(state: GameState, player: PlayerId, kind: TargetKind, selfUid: number): number[] {
  const opp = other(player);
  const uids = (ms: { card: CardInstance }[]) => ms.map((m) => m.card.uid);
  switch (kind) {
    case 'oppMonster': return uids(monstersOf(state, opp));
    case 'ownMonster': return uids(monstersOf(state, player));
    case 'ownFaceUpMonster': return uids(monstersOf(state, player).filter((m) => m.faceUp));
    case 'anyMonster': return uids([...monstersOf(state, player), ...monstersOf(state, opp)]);
    case 'oppSpellTrap': return uids(spellTrapsOf(state, opp));
    case 'anySpellTrap':
      return uids([...spellTrapsOf(state, player), ...spellTrapsOf(state, opp)]).filter((u) => u !== selfUid);
    case 'ownGraveMonster':
      return state.players[player].grave.filter((c) => getDef(c.defId).kind === 'monster').map((c) => c.uid);
  }
}

// ===== 行動の適用 =====

export function isLegal(state: GameState, player: PlayerId, action: Action): boolean {
  if (action.type === 'surrender') return state.winner === null;
  const key = JSON.stringify(action);
  return legalActions(state, player).some((a) => JSON.stringify(a) === key);
}

/** 行動を適用した新しい状態を返す (元の状態は変更しない) */
export function applyAction(prev: GameState, player: PlayerId, action: Action): GameState {
  if (!isLegal(prev, player, action)) throw new Error(`不正な行動: ${JSON.stringify(action)}`);
  const state = cloneState(prev);
  const me = state.players[player];

  switch (action.type) {
    case 'surrender':
      log(state, `${state.players[action.player].name} はサレンダーした`);
      state.winner = other(action.player);
      return state;

    case 'discard': {
      const i = me.hand.findIndex((c) => c.uid === action.uid);
      const [c] = me.hand.splice(i, 1);
      sendToGrave(state, c);
      log(state, `${me.name} は ${cardName(c)} を捨てた`);
      if (me.hand.length <= HAND_LIMIT) {
        state.pending = null;
        startTurn(state, other(state.current));
      }
      return state;
    }

    case 'summon':
    case 'set': {
      const i = me.hand.findIndex((c) => c.uid === action.uid);
      const [card] = me.hand.splice(i, 1);
      for (const t of action.tributes) destroyMonster(state, t, 'リリース');
      const zone = freeMonsterZone(state, player);
      const faceUp = action.type === 'summon';
      const slot: MonsterSlot = {
        card, position: faceUp ? 'atk' : 'def', faceUp, summonedTurn: state.turn,
        positionChangedTurn: state.turn, attacksMade: 0, tempAtk: 0,
      };
      me.monsters[zone] = slot;
      me.normalSummonUsed = true;
      if (faceUp) {
        log(state, `${me.name} は ${cardName(card)} を召喚`);
        afterSummon(state, player, slot);
      } else {
        log(state, `${me.name} はモンスターをセット`);
      }
      return state;
    }

    case 'flipSummon': {
      const loc = findMonster(state, action.uid)!;
      loc.slot.faceUp = true;
      loc.slot.position = 'atk';
      loc.slot.positionChangedTurn = state.turn;
      log(state, `${me.name} は ${cardName(loc.slot.card)} を反転召喚`);
      triggerFlip(state, player, loc.slot);
      if (findMonster(state, action.uid)) afterSummon(state, player, loc.slot);
      return state;
    }

    case 'changePosition': {
      const loc = findMonster(state, action.uid)!;
      loc.slot.position = loc.slot.position === 'atk' ? 'def' : 'atk';
      loc.slot.positionChangedTurn = state.turn;
      log(state, `${cardName(loc.slot.card)} を${loc.slot.position === 'atk' ? '攻撃' : '守備'}表示に変更`);
      return state;
    }

    case 'setSpellTrap': {
      const i = me.hand.findIndex((c) => c.uid === action.uid);
      const [card] = me.hand.splice(i, 1);
      const zone = freeSpellTrapZone(state, player);
      me.spellTraps[zone] = { card, faceUp: false, setTurn: state.turn, equippedTo: null };
      log(state, `${me.name} は魔法・罠カードをセット`);
      return state;
    }

    case 'activate':
      activateCard(state, player, action.uid, action.target);
      return state;

    case 'attack':
      declareAttack(state, player, action.uid, action.target);
      return state;

    case 'pass':
      resolvePendingAfterResponse(state);
      return state;

    case 'nextPhase':
      advancePhase(state);
      return state;
  }
}

function afterSummon(state: GameState, player: PlayerId, slot: MonsterSlot): void {
  const def = monsterDef(slot);
  def.onSummon?.(ctxFor(state, player, slot.card, null, null));
  if (state.winner !== null) return;
  // 相手に罠で応答する機会を与える
  if (findMonster(state, slot.card.uid)) {
    openResponse(state, {
      kind: 'response', responder: other(player), trigger: 'oppSummon',
      summonedUid: slot.card.uid, negated: false,
    });
  }
}

function triggerFlip(state: GameState, controller: PlayerId, slot: MonsterSlot): void {
  const def = monsterDef(slot);
  if (def.onFlip) {
    log(state, `${def.name} のリバース効果発動！`);
    def.onFlip(ctxFor(state, controller, slot.card, null, null));
  }
}

/** 応答できるカードがある場合のみ応答待ちにする */
function openResponse(state: GameState, pending: Pending & { kind: 'response' }): void {
  state.pending = pending;
  const options = legalActions(state, pending.responder);
  if (options.length <= 1) {
    // pass しかない
    resolvePendingAfterResponse(state);
  }
}

function activateCard(state: GameState, player: PlayerId, uid: number, target: number | null): void {
  const me = state.players[player];
  let card: CardInstance;
  let zone: number;
  const handIdx = me.hand.findIndex((c) => c.uid === uid);
  if (handIdx >= 0) {
    [card] = me.hand.splice(handIdx, 1);
    zone = freeSpellTrapZone(state, player);
    me.spellTraps[zone] = { card, faceUp: true, setTurn: state.turn, equippedTo: null };
  } else {
    const loc = findSpellTrap(state, uid)!;
    card = loc.slot.card;
    zone = loc.zone;
    loc.slot.faceUp = true;
  }
  const def = getDef(card.defId);
  const pending = state.pending;
  log(state, `${me.name} は ${def.name} を発動${target !== null ? ` (対象: ${targetName(state, target)})` : ''}`);

  const ctx = ctxFor(state, player, card, target, pending);
  if (def.kind === 'spell' && def.spellType === 'equip') {
    me.spellTraps[zone]!.equippedTo = target;
    def.effect?.resolve(ctx);
  } else if (def.kind !== 'monster') {
    def.effect?.resolve(ctx);
  }

  // 通常魔法・通常罠は墓地へ
  const keep =
    (def.kind === 'spell' && (def.spellType === 'continuous' || def.spellType === 'equip')) ||
    (def.kind === 'trap' && def.trapType === 'continuous');
  if (!keep) {
    const loc = findSpellTrap(state, card.uid);
    if (loc) {
      state.players[loc.player].spellTraps[loc.zone] = null;
      sendToGrave(state, card);
    }
  }
  // 装備先がいなくなった装備魔法を処理
  cleanupEquips(state);

  if (pending?.kind === 'response' && state.winner === null) {
    // 応答で発動した後は、続けて応答できるならもう一度チャンスを与える
    const more = legalActions(state, pending.responder);
    if (more.length <= 1) resolvePendingAfterResponse(state);
  }
}

function targetName(state: GameState, uid: number): string {
  const m = findMonster(state, uid);
  if (m) return m.slot.faceUp ? cardName(m.slot.card) : '裏側モンスター';
  const s = findSpellTrap(state, uid);
  if (s) return s.slot.faceUp ? cardName(s.slot.card) : '裏側カード';
  for (const p of state.players) {
    const g = p.grave.find((c) => c.uid === uid);
    if (g) return cardName(g);
  }
  return '?';
}

function cleanupEquips(state: GameState): void {
  for (const p of [0, 1] as PlayerId[]) {
    state.players[p].spellTraps.forEach((st, i) => {
      if (st && st.equippedTo !== null && !findMonster(state, st.equippedTo)) {
        state.players[p].spellTraps[i] = null;
        sendToGrave(state, st.card);
      }
    });
  }
}

// ===== バトル =====

function declareAttack(state: GameState, player: PlayerId, uid: number, target: number | null): void {
  const att = findMonster(state, uid)!;
  att.slot.attacksMade++;
  const tName = target === null ? 'ダイレクトアタック' : targetName(state, target);
  log(state, `${cardName(att.slot.card)} の攻撃 → ${tName}`);
  openResponse(state, {
    kind: 'response', responder: other(player), trigger: 'oppAttack',
    attackerUid: uid, targetUid: target, negated: false,
  });
}

function resolvePendingAfterResponse(state: GameState): void {
  const pend = state.pending;
  state.pending = null;
  if (!pend || pend.kind !== 'response') return;
  if (pend.trigger === 'oppAttack' && !pend.negated && state.winner === null) {
    resolveBattle(state, pend.attackerUid!, pend.targetUid ?? null);
  }
}

function resolveBattle(state: GameState, attackerUid: number, targetUid: number | null): void {
  const att = findMonster(state, attackerUid);
  if (!att) return; // 攻撃モンスターがいなくなった
  const attacker = att.player;
  const defender = other(attacker);
  if (targetUid === null) {
    // 直接攻撃: 攻撃宣言後に相手モンスターが現れていても簡易的にそのまま通す
    damage(state, defender, stats(state, att.slot).atk);
    return;
  }
  const tgt = findMonster(state, targetUid);
  if (!tgt) {
    log(state, '攻撃対象がいなくなったため攻撃は中断された');
    return;
  }
  // 裏側守備モンスターは表にする
  let flipped = false;
  if (!tgt.slot.faceUp) {
    tgt.slot.faceUp = true;
    flipped = true;
    log(state, `${cardName(tgt.slot.card)} が表になった`);
  }
  const aStats = stats(state, att.slot);
  const tStats = stats(state, tgt.slot);
  const aDef = monsterDef(att.slot);
  const tDef = monsterDef(tgt.slot);
  let attackerDestroyed = false;
  let targetDestroyed = false;

  if (tgt.slot.position === 'atk') {
    if (aStats.atk > tStats.atk) {
      damage(state, defender, aStats.atk - tStats.atk);
      targetDestroyed = true;
    } else if (aStats.atk < tStats.atk) {
      damage(state, attacker, tStats.atk - aStats.atk);
      attackerDestroyed = true;
    } else if (aStats.atk > 0) {
      targetDestroyed = true;
      attackerDestroyed = true;
    }
  } else {
    if (aStats.atk > tStats.def) targetDestroyed = true;
    else if (aStats.atk < tStats.def) damage(state, attacker, tStats.def - aStats.atk);
  }

  if (tDef.battleIndestructible) targetDestroyed = false;
  if (aDef.battleIndestructible) attackerDestroyed = false;

  if (targetDestroyed) {
    destroyMonster(state, tgt.slot.card.uid, '戦闘で破壊');
    tDef.onBattleDestroyed?.(ctxFor(state, defender, tgt.slot.card, null, null));
    if (!attackerDestroyed && findMonster(state, att.slot.card.uid)) {
      aDef.onDestroyByBattle?.(ctxFor(state, attacker, att.slot.card, tgt.slot.card.uid, null));
    }
  }
  if (attackerDestroyed) {
    destroyMonster(state, att.slot.card.uid, '戦闘で破壊');
    aDef.onBattleDestroyed?.(ctxFor(state, attacker, att.slot.card, null, null));
  }
  if (flipped && state.winner === null) triggerFlip(state, defender, tgt.slot);
  cleanupEquips(state);
}

// ===== フェイズ進行 =====

function advancePhase(state: GameState): void {
  switch (state.phase) {
    case 'main1':
      state.phase = state.turn === 1 ? 'end' : 'battle';
      if (state.phase === 'end') return endTurn(state);
      return;
    case 'battle':
      state.phase = 'main2';
      return;
    case 'main2':
      state.phase = 'end';
      return endTurn(state);
    default:
      return;
  }
}

function endTurn(state: GameState): void {
  const p = state.current;
  for (const m of monstersOf(state, p)) m.tempAtk = 0;
  for (const m of monstersOf(state, other(p))) m.tempAtk = 0;
  if (state.players[p].hand.length > HAND_LIMIT) {
    log(state, `${state.players[p].name} は手札が${HAND_LIMIT}枚になるように捨てる`);
    state.pending = { kind: 'discard', player: p };
    return;
  }
  startTurn(state, other(p));
}

function startTurn(state: GameState, p: PlayerId): void {
  state.turn++;
  state.current = p;
  const me = state.players[p];
  me.normalSummonUsed = false;
  for (const m of monstersOf(state, p)) m.attacksMade = 0;
  log(state, `--- ターン${state.turn} (${me.name}) ---`);
  state.phase = 'draw';
  draw(state, p, 1);
  if (state.winner !== null) return;
  state.phase = 'standby';
  for (const st of spellTrapsOf(state, p)) {
    if (!st.faceUp) continue;
    const d = getDef(st.card.defId);
    if (d.kind === 'spell' && d.onStandby) d.onStandby(ctxFor(state, p, st.card, null, null));
    if (state.winner !== null) return;
  }
  state.phase = 'main1';
}

// ===== 表示用 =====

export function describeAction(state: GameState, action: Action): string {
  const name = (uid: number) => targetName(state, uid) !== '?' ? targetName(state, uid) : handName(state, uid);
  switch (action.type) {
    case 'summon':
      return action.tributes.length
        ? `アドバンス召喚 (リリース: ${action.tributes.map(name).join('、')})`
        : '召喚';
    case 'set':
      return action.tributes.length
        ? `アドバンスセット (リリース: ${action.tributes.map(name).join('、')})`
        : 'セット';
    case 'flipSummon': return '反転召喚';
    case 'changePosition': return '表示形式を変更';
    case 'activate': return action.target === null ? '発動' : `発動 → ${name(action.target)}`;
    case 'setSpellTrap': return 'セット';
    case 'attack': return action.target === null ? 'ダイレクトアタック' : `攻撃 → ${name(action.target)}`;
    case 'nextPhase': return '次のフェイズへ';
    case 'pass': return '何もしない';
    case 'discard': return '捨てる';
    case 'surrender': return 'サレンダー';
  }
}

function handName(state: GameState, uid: number): string {
  for (const p of state.players) {
    const c = p.hand.find((x) => x.uid === uid);
    if (c) return cardName(c);
  }
  return '?';
}

export const PHASE_NAMES: Record<string, string> = {
  draw: 'ドローフェイズ', standby: 'スタンバイフェイズ', main1: 'メインフェイズ1',
  battle: 'バトルフェイズ', main2: 'メインフェイズ2', end: 'エンドフェイズ',
};

