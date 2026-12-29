import { beforeAll, describe, expect, it } from 'vitest';
import { autoTurn, finishTurn, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { closesForMelee } from '../../../../src/game/cwn/combat/engage.ts';
import type { Intent } from '../../../../src/game/cwn/combat/foe-intents.ts';
import { plansNow } from '../../../../src/game/cwn/combat/foe-plans.ts';
import { magicOf } from '../../../../src/game/cwn/combat/foe-magic.ts';
import { layGround } from '../../../../src/game/cwn/combat/ground.ts';
import { roleOf } from '../../../../src/game/cwn/combat/roles.ts';
import { bestAttack, bestStrike } from '../../../../src/game/cwn/combat/targeting.ts';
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
  /** Hit once the crew’s orders were given: by a gang, a held attack, or a spirit. */
  late: boolean;
}

/** Turns in which a foe that could attack didn't, or a rusher held back a blow it could strike. */
const idle: { crew: string; who: string; plan: Intent | undefined; log: string[] }[] = [];

const others = (b: Battle) => b.combatants.filter((x) => x.side === 'party' && x.status === 'up');
/** Whether a foe could attack this turn: from here, from close, or by closing with someone. */
function canFight(b: Battle, c: Combatant): boolean {
  if (magicOf(b, c) || bestAttack(b, c)) return true;
  const held = c.fixed || c.spell.snared || c.pinned;
  if (c.band === 'far' && !held && bestAttack(b, { ...c, band: 'close' })) return true;
  if (roleOf(c).fights !== 'rusher' || held || c.band === 'far') return false;
  const inMelee = others(b).filter((x) => x.band === 'melee');
  const prey = inMelee.length > 0 || !closesForMelee(c) ? inMelee : others(b);
  return prey.some(
    (x) => x.band !== 'far' && bestStrike(b, { ...c, band: 'melee' }, { ...x, band: 'melee' }),
  );
}

/** Magic used, or a turn lost to a spell, a program, or a spirit, as the log tells it. */
const FOUGHT = / (casts|tears at|tries to banish) /;
const LOST =
  /loses their action|fires at nothing|turns on|turns and runs|loses the turn|stands confused|astray/;

const at = (b: Battle, id: string) =>
  structuredClone(b.combatants.find((c) => c.id === id) as Combatant);

function foesPlay(
  b: Battle,
  rng: Rng,
  shown: ReturnType<typeof plansNow>,
  turns: Turn[],
  crew: string,
  given: number,
): void {
  for (const c of b.combatants.filter((x) => x.side === 'enemy' && /npc|machine/.test(x.kind))) {
    const plan = b.plans?.[c.id];
    if (c.status !== 'up' || b.winner) continue;
    const [logged, blows, before] = [b.log.length, b.events?.length ?? 0, structuredClone(c)];
    const whom = plan && 'target' in plan ? plan.target : undefined;
    const target = whom === undefined ? {} : { target: at(b, whom) };
    const [could, met] = [canFight(b, c), c.band === 'melee' && bestAttack(b, c) !== null];
    autoTurn(b, rng, c);
    const log = b.log.slice(logged);
    const fought =
      (b.events ?? []).slice(blows).some((e) => e.actor === c.id) ||
      log.some((l) => FOUGHT.test(l));
    const reloads = plan?.kind === 'reload' && !met;
    const holds =
      roleOf(c).fights === 'rusher' &&
      c.band === 'melee' &&
      !c.mainUsed &&
      others(b).some((x) => bestStrike(b, c, x));
    if (c.status === 'up' && !log.some((l) => LOST.test(l)))
      if ((could && !fought && !reloads) || holds) idle.push({ crew, who: c.name, plan, log });
    if (!plan) continue;
    turns.push({
      plan,
      shown: shown.get(c.id)?.spoiled,
      before,
      after: structuredClone(c),
      ...target,
      ...(whom !== undefined && { targetAfter: at(b, whom) }),
      log,
      struck: (b.events ?? [])
        .slice(blows)
        .filter((e) => e.actor === c.id)
        // Whoever shields the one it meant takes the blow.
        .map((e) => e.ward ?? e.target),
      late: (b.events ?? []).slice(given).some((e) => e.target === c.id),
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
    const given = b.events?.length ?? 0;
    finishTurn(b, rng);
    if ((b.turn as string) === 'enemy')
      foesPlay(b, rng, shown, turns, restless ? 'restless' : 'idle', given);
    toPartyTurn(b, rng);
  }
  return turns;
}

const spoiled = (t: Turn) => t.log.some((l) => l.includes('changes plans'));
/** Whether a held attack felled the foe, or its side broke and ran, before it could. */
const stopped = (t: Turn) => t.late && t.after.status !== 'up';
/** Whether the foe did what its plan says, read off the blows, the log, and where it stands. */
function kept({ plan, before, after, targetAfter, log, struck }: Turn): boolean {
  const said = (what: string) => log.some((l) => l.startsWith(`${before.name} ${what}`));
  switch (plan.kind) {
    case 'shoot':
      return struck.length > 0 && struck.every((id) => id === plan.target);
    case 'rush':
      return (
        struck.every((id) => id === plan.target) &&
        // Once it has struck, a shooter may step back from whoever it felled.
        (struck.length > 0 || after.band === 'melee') &&
        targetAfter?.band === 'melee'
      );
    case 'magic':
      return plan.does.kind === 'cast'
        ? said('casts') && log.some((l) => l.includes(` at ${targetAfter?.name}.`))
        : log.some(
            (l) => /(tears at|tries to banish)/.test(l) && l.includes(`${targetAfter?.name}`),
          );
    case 'pin':
      return struck.length === 1 && struck[0] === plan.target;
    case 'suppress':
      return said(`rakes ${plan.band} range`) && struck.length > 0;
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
      expect(turns.filter((t) => !spoiled(t) && !kept(t) && !stopped(t))).toEqual([]);
      for (const kind of ['shoot', 'rush', 'magic', 'reload', 'move'])
        expect(turns.some((t) => t.plan.kind === kind && kept(t))).toBe(true);
    }
  });

  it('a foe that can attack does, unless it meant to reload or something takes its turn', () => {
    expect(idle).toEqual([]);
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
    expect(late.filter((t) => t.target?.status === 'up' && !t.late).map((t) => t.log[0])).toEqual(
      [],
    );
  });

  it('a plan shown as spoiled is hardly ever kept', () => {
    const doubted = (all.restless as Turn[]).filter((t) => typeof t.shown === 'string');
    expect(doubted.length).toBeGreaterThan(100);
    expect(doubted.filter(spoiled).length / doubted.length).toBeGreaterThan(0.95);
  });
});
