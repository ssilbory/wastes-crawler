// The two players pnpm chrome:fights compares, and how a fight went for the crew.
import { act, type Action } from '../../src/game/cwn/combat/actions.ts';
import { advance, autoResolve, settle, toPartyTurn } from '../../src/game/cwn/combat/ai.ts';
import { foesOf, isUp } from '../../src/game/cwn/combat/attack.ts';
import { attackOdds } from '../../src/game/cwn/combat/odds.ts';
import type { Battle, Combatant } from '../../src/game/cwn/combat/types.ts';
import { createRng, type Rng } from '../../src/rules/rng.ts';
import type { CrewPlan } from './crews.ts';
import type { Fight } from './fights.ts';

/** A fight still going after this many rounds counts as one the crew didn't win. */
const ROUNDS = 50;

/** A player's crew turns and the foes' between them, until the fight ends or runs too long. */
export type Player = (b: Battle, rng: Rng) => void;

/** One operator's plain attack: their best weapon on the first foe standing they can reach. */
function plainAttack(b: Battle, c: Combatant): Action | null {
  for (const target of foesOf(b, c).filter(isUp)) {
    const worth = c.weapons.map((w) => {
      const odds = attackOdds(b, c, w, target);
      return odds ? odds.hit * (odds.damage.min + odds.damage.max) : -1;
    });
    // A hopeless shot is still taken: this player never looks for a better place to stand.
    const best = Math.max(...worth);
    if (best >= 0)
      return { kind: 'attack', actor: c.id, weapon: worth.indexOf(best), target: target.id };
  }
  return null;
}

/** Gives an order, which this player only does when it's legal. */
function give(b: Battle, rng: Rng, a: Action): void {
  const why = act(b, rng, a);
  if (why) throw new Error(`${a.actor} can't ${a.kind}: ${why}`);
}

/** With no attack to make: reload an empty weapon, else step in; null once there's no closer to be. */
function getReady(c: Combatant): Action | null {
  const empty = c.weapons.findIndex((w) => w.loaded === 0);
  if (empty >= 0 && c.spareRounds !== 0) return { kind: 'reload', actor: c.id, weapon: empty };
  return c.band === 'melee' ? null : { kind: 'move', actor: c.id, toward: true };
}

/** Everyone makes the same plain attack every turn: no bursts, cover, first aid, magic, or drones. */
export const sameAttack: Player = (b, rng) => {
  toPartyTurn(b, rng);
  while (!b.winner && b.round <= ROUNDS) {
    for (const c of b.combatants.filter((x) => x.kind === 'operator')) {
      if (b.winner || !isUp(c) || c.mainUsed) continue;
      const order = plainAttack(b, c) ?? getReady(c);
      if (!order) continue;
      give(b, rng, order);
      settle(b, rng);
      // A slow reload takes the Main action, and leaves none to attack with.
      if (order.kind === 'attack' || b.winner || c.mainUsed) continue;
      const then = plainAttack(b, c);
      if (then) give(b, rng, then);
      settle(b, rng);
    }
    advance(b, rng);
  }
};

export const autoPlayer: Player = (b, rng) => {
  toPartyTurn(b, rng);
  autoResolve(b, rng, ROUNDS);
};

export interface Tally {
  won: number;
  rounds: number;
  /** Operators a fight, on average, left down but alive, and dead. */
  down: number;
  dead: number;
}

/** A fight played many times over, each from its own seed. */
export function measure(
  fight: Fight,
  player: Player,
  runs: number,
  seed: string,
  plan: CrewPlan = { size: null, rolls: 1 },
): Tally {
  const total: Tally = { won: 0, rounds: 0, down: 0, dead: 0 };
  for (let i = 0; i < runs; i++) {
    const rng = createRng(`${seed}-${fight.crew}-${fight.map}-${fight.foes}-${i}`);
    const b = fight.begin(rng, plan, i);
    player(b, rng);
    const crew = b.combatants.filter((c) => c.kind === 'operator');
    total.won += b.winner === 'party' ? 1 : 0;
    total.rounds += Math.min(b.round, ROUNDS);
    total.down += crew.filter((c) => ['mortal', 'stable', 'down'].includes(c.status)).length;
    total.dead += crew.filter((c) => c.status === 'dead').length;
  }
  return {
    won: total.won / runs,
    rounds: total.rounds / runs,
    down: total.down / runs,
    dead: total.dead / runs,
  };
}
