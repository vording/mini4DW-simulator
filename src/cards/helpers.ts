import {
  cardName, damage, destroyMonster, destroySpellTrap, draw, findMonster, heal, log,
  monstersOf, other, spellTrapsOf, stats,
} from '../engine/core';
import { getDef } from '../engine/registry';
import type {
  ActivatedEffect, Attribute, EffectContext, MonsterDef, Race, SpellDef, StatMod, TrapDef,
  TrapTrigger,
} from '../engine/types';

// カード定義を簡潔に書くためのヘルパー

export const ZERO: StatMod = { atk: 0, def: 0 };

type MonsterOpts = Partial<Omit<MonsterDef, 'id' | 'name' | 'kind' | 'level' | 'atk' | 'def' | 'attribute' | 'race'>>;

export function monster(
  id: string, name: string, attribute: Attribute, race: Race, level: number,
  atk: number, def: number, text: string, opts: MonsterOpts = {},
): MonsterDef {
  const isEffect = !!(opts.onFlip || opts.onSummon || opts.onBattleDestroyed || opts.onDestroyByBattle ||
    opts.selfMod || opts.directAttacker || opts.cannotAttack || opts.doubleAttack || opts.battleIndestructible);
  return {
    id, name, kind: 'monster', set: '', text, level, atk, def, attribute, race,
    monsterType: isEffect ? 'effect' : 'normal', ...opts,
  };
}

export function spell(id: string, name: string, spellType: SpellDef['spellType'], text: string, opts: Partial<SpellDef> = {}): SpellDef {
  return { id, name, kind: 'spell', set: '', spellType, text, ...opts };
}

export function trap(
  id: string, name: string, trapType: TrapDef['trapType'], trigger: TrapTrigger, text: string,
  effect: ActivatedEffect, opts: Partial<TrapDef> = {},
): TrapDef {
  return { id, name, kind: 'trap', set: '', trapType, trigger, text, effect, ...opts };
}

// ----- よく使う効果 -----

export const fx = {
  draw: (n: number) => (ctx: EffectContext) => draw(ctx.state, ctx.player, n),
  burn: (n: number) => (ctx: EffectContext) => damage(ctx.state, other(ctx.player), n),
  heal: (n: number) => (ctx: EffectContext) => heal(ctx.state, ctx.player, n),
  destroyTarget: (ctx: EffectContext) => {
    if (ctx.target === null) return;
    if (!destroyMonster(ctx.state, ctx.target)) destroySpellTrap(ctx.state, ctx.target);
  },
  /** 相手の攻撃力が最も高いモンスターを破壊 (対象をとらない) */
  destroyStrongestOpp: (ctx: EffectContext) => {
    const opp = monstersOf(ctx.state, other(ctx.player));
    if (opp.length === 0) return;
    const best = opp.reduce((a, b) => (stats(ctx.state, b).atk > stats(ctx.state, a).atk ? b : a));
    destroyMonster(ctx.state, best.card.uid);
  },
  /** 相手の裏側の魔法・罠を1枚破壊 (対象をとらない) */
  destroyOppSetCard: (ctx: EffectContext) => {
    const set = spellTrapsOf(ctx.state, other(ctx.player)).find((s) => !s.faceUp);
    if (set) destroySpellTrap(ctx.state, set.card.uid);
  },
  /** 攻撃を無効にする (攻撃宣言時の罠用) */
  negateAttack: (ctx: EffectContext) => {
    if (ctx.pending?.kind === 'response') {
      ctx.pending.negated = true;
      log(ctx.state, '攻撃が無効になった');
    }
  },
  /** 攻撃モンスターを破壊 */
  destroyAttacker: (ctx: EffectContext) => {
    if (ctx.pending?.kind === 'response' && ctx.pending.attackerUid !== undefined) {
      destroyMonster(ctx.state, ctx.pending.attackerUid);
    }
  },
  /** 召喚されたモンスターを破壊 */
  destroySummoned: (ctx: EffectContext) => {
    if (ctx.pending?.kind === 'response' && ctx.pending.summonedUid !== undefined) {
      destroyMonster(ctx.state, ctx.pending.summonedUid);
    }
  },
};

/** 攻撃モンスターの情報 */
export function attackerSlot(ctx: EffectContext) {
  if (ctx.pending?.kind !== 'response' || ctx.pending.attackerUid === undefined) return null;
  return findMonster(ctx.state, ctx.pending.attackerUid)?.slot ?? null;
}

export function summonedSlot(ctx: EffectContext) {
  if (ctx.pending?.kind !== 'response' || ctx.pending.summonedUid === undefined) return null;
  return findMonster(ctx.state, ctx.pending.summonedUid)?.slot ?? null;
}

/** 対象モンスターの種族・属性チェック */
export function targetIs(pred: (d: MonsterDef) => boolean) {
  return (ctx: EffectContext, uid: number) => {
    const m = findMonster(ctx.state, uid);
    if (!m) return false;
    return pred(getDef(m.slot.card.defId) as MonsterDef);
  };
}

export function nameOf(ctx: EffectContext, uid: number): string {
  const m = findMonster(ctx.state, uid);
  return m ? cardName(m.slot.card) : '';
}
