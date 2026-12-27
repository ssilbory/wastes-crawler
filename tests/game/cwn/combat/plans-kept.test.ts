import { beforeAll, describe, expect, it } from 'vitest';
import { autoTurn, finishTurn, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import type { Intent } from '../../../../src/game/cwn/combat/foe-intents.ts';
import { plansNow } from '../../../../src/game/cwn/combat/foe-plans.ts';
import { layGround } from '../../../../src/game/cwn/combat/ground.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { BANDS } from '../../../../src/rules/cwn/bands.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { rules } from '../fixture.ts';
import { KINDS } from './seeded-fights.ts';
import { restlessTurn } from './seeded-play.ts';

/** A foe's turn, as the plan it had meets what it did. */
interface Turn {
  plan: Intent;
  /** The plan as the end of the crew's own orders showed it. */
  shown: string | null | undefined;
  before: Combatant;
  after: Combatant;
  /** Who it meant it for, just before and just after. */
  target?: Combatant;
  targetAfter?: Combatant;
  log: string[];
  struck: string[];
}

const at = (b: Battle, id: string) =>
  structuredClone(b.combatants.find((c) => c.id === id) as Combatant);

function foesPlay(b: Battle, rng: Rng, shown: ReturnType<typeof plansNow>, turns: Turn[]): void {
  for (const c of b.combatants.filter((x) => x.side === 'enemy' && x.kind === 'npc')) {
    const plan = b.plans?.[c.id];
    if (c.status !== 'up' || b.winner) continue;
    const [logged, blows, before] = [b.log.length, b.events?.length ?? 0, structuredClone(c)];
    const whom = plan && 'target' in plan ? plan.target : undefined;
    const target = whom === undefined ? {} : { target: at(b, whom) };
    autoTurn(b, rng, c);
    if (!plan) continue;
    turns.push({
      plan,
      shown: shown.get(c.id)?.spoiled,
      before,
      after: structuredClone(c),
      ...target,
      ...(whom !== undefined && { targetAfter: at(b, whom) }),
      log: b.log.slice(logged),
      struck: (b.events ?? [])
        .slice(blows)
        .filter((e) => e.actor === c.id)
        .map((e) => e.target),
    });
  }
  delete b.plans;
  finishTurn(b, rng);
}

/** Every foe's turn over a fight, against a crew who stand idle or take any legal order. */
function watch(kind: string, seed: string, restless: boolean): Turn[] {
  const rng = createRng(`${kind}-${seed}`);
  const orders = createRng(`${kind}-orders-${seed}`);
  const b = layGround((KINDS[kind] as (rng: Rng) => Battle)(rng), rng, rules, 'street');
  const turns: Turn[] = [];
  toPartyTurn(b, rng);
  while (!b.winner && b.round <= 12) {
    if (restless) restlessTurn(b, rng, orders);
    const shown = plansNow(b);
    const state = rng.state();
    plansNow(b);
    expect(rng.state()).toEqual(state);
    if (b.winner) break;
    finishTurn(b, rng);
    if ((b.turn as string) === 'enemy') foesPlay(b, rng, shown, turns);
    toPartyTurn(b, rng);
  }
  return turns;
}

const spoiled = (t: Turn) => t.log.some((l) => l.includes('changes plans'));
/** Whether the foe did what its plan says, read off the blows, the log, and where it stands. */
function kept({ plan, before, after, targetAfter, log, struck }: Turn): boolean {
  const said = (what: string) => log.some((l) => l.startsWith(`${before.name} ${what}`));
  switch (plan.kind) {
    case 'shoot':
      return struck.length > 0 && struck.every((id) => id === plan.target);
    case 'rush':
      return (
        struck.every((id) => id === plan.target) &&
        after.band === 'melee' &&
        targetAfter?.band === 'melee'
      );
    case 'magic':
      return plan.does.kind === 'cast'
        ? said('casts') && log.some((l) => l.includes(` at ${targetAfter?.name}.`))
        : log.some(
            (l) => /(tears at|tries to banish)/.test(l) && l.includes(`${targetAfter?.name}`),
          );
    case 'reload':
      return said('reloads') && struck.length === 0;
    case 'move':
      return BANDS.indexOf(after.band) < BANDS.indexOf(before.band) && struck.length === 0;
    case 'cover':
      return said('takes cover') && struck.length === 0;
  }
}

describe('foes keep to the plans they show', { timeout: 60_000 }, () => {
  const all: Record<string, Turn[]> = {};
  beforeAll(() => {
    const kinds = [
      'foot on ground',
      'dungeon on ground',
      'magic on ground',
      'hired',
      'undead',
      'spirits',
    ];
    for (const crew of ['idle', 'restless'])
      all[crew] = kinds.flatMap((k) =>
        Array.from({ length: 12 }, (_, i) => watch(k, `${i}`, crew === 'restless')).flat(),
      );
  }, 60_000);

  it('whatever the crew does, a foe does what it showed or says that it changed plans', () => {
    for (const turns of Object.values(all)) {
      expect(turns.length).toBeGreaterThan(1000);
      expect(turns.filter((t) => !spoiled(t) && !kept(t))).toEqual([]);
      for (const kind of ['shoot', 'rush', 'magic', 'reload', 'move'])
        expect(turns.some((t) => t.plan.kind === kind && kept(t))).toBe(true);
    }
  });

  it('with the crew idle, nothing spoils a plan but its target falling first', () => {
    const changed = (all.idle as Turn[]).filter(spoiled);
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.filter((t) => t.target?.status === 'up')).toEqual([]);
    expect((all.idle as Turn[]).filter((t) => t.shown !== null)).toEqual([]);
  });

  it('a plan shown as holding is spoiled only by what comes after the crew’s orders', () => {
    const late = (all.restless as Turn[]).filter((t) => t.shown === null && spoiled(t));
    expect(late.length).toBeGreaterThan(0);
    expect(late.filter((t) => t.target?.status === 'up').map((t) => t.log[0])).toEqual([]);
  });

  it('a plan shown as spoiled is hardly ever kept', () => {
    const doubted = (all.restless as Turn[]).filter((t) => typeof t.shown === 'string');
    expect(doubted.length).toBeGreaterThan(100);
    expect(doubted.filter(spoiled).length / doubted.length).toBeGreaterThan(0.95);
  });
});
