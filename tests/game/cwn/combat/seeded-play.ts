// Playing the seeded fights through: on auto-resolve, or with a restless crew who take any legal
// order, drawn from a stream of their own.
import { createHash } from 'node:crypto';
import { act, whyNot, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { advance, autoResolve, settle, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../../../src/game/cwn/combat/driving.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { BANDS } from '../../../../src/rules/cwn/bands.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { nth } from './helpers.ts';
import { KINDS } from './seeded-fights.ts';

/** Every order an operator could legally be given now, grouped by kind. */
export function legalOrders(b: Battle, c: Combatant): Action[][] {
  const actor = c.id;
  const each = (make: (weapon: number, target: string) => Action) =>
    c.weapons.flatMap((_, w) => b.combatants.map((t) => make(w, t.id)));
  const mounts = b.combatants.find((v) => v.id === c.aboard)?.weapons ?? [];
  const groups: Action[][] = [
    each((weapon, target) => ({ kind: 'attack', actor, weapon, target })),
    each((weapon, target) => ({ kind: 'attack', actor, weapon, target, burst: true })),
    each((weapon, target) => ({ kind: 'charge', actor, weapon, target })),
    mounts.flatMap((_, mount) =>
      b.combatants.map((t): Action => ({ kind: 'fire-mount', actor, mount, target: t.id })),
    ),
    b.combatants.map((t): Action => ({ kind: 'ram', actor, target: t.id })),
    [true, false].flatMap((toward) =>
      b.combatants.map((t): Action => ({ kind: 'drive', actor, target: t.id, toward })),
    ),
    (c.mage?.prepared ?? []).flatMap((p) =>
      b.combatants.map((t): Action => ({ kind: 'cast', actor, spell: p.id, target: t.id })),
    ),
    (c.summon?.designs ?? []).map((d): Action => ({ kind: 'summon', actor, design: d.id })),
    (c.graced?.blades ?? []).map((_, blade): Action => ({ kind: 'conjure', actor, blade })),
    c.weapons.flatMap((_, weapon): Action[] => [
      { kind: 'shock-burst', actor, weapon },
      { kind: 'thermal-charge', actor, weapon },
      { kind: 'reload', actor, weapon },
    ]),
    b.combatants
      .filter((d) => d.pilot === actor)
      .flatMap((d) =>
        b.combatants.map((t): Action => ({
          kind: 'drone-attack',
          actor,
          drone: d.id,
          target: t.id,
        })),
      ),
    b.combatants.map((t): Action => ({ kind: 'first-aid', actor, target: t.id })),
    [
      { kind: 'reflexes', actor },
      { kind: 'total-defense', actor },
    ],
    [
      { kind: 'move', actor, toward: true },
      { kind: 'move', actor, toward: false },
      { kind: 'cover', actor },
      { kind: 'withdraw', actor },
      ...(b.ground?.spots ?? []).map((s): Action => ({ kind: 'take-spot', actor, spot: s.id })),
    ],
    each((weapon, target) => ({ kind: 'gang-up', actor, weapon, target })),
    [
      { kind: 'gang-attack', actor },
      { kind: 'gang-attack', actor, burst: true },
    ],
    c.weapons.map((_, weapon): Action => ({ kind: 'hold', actor, weapon, target: null })),
    each((weapon, target) => ({ kind: 'hold', actor, weapon, target })),
    b.combatants.flatMap((t): Action[] => [
      { kind: 'shield', actor, target: t.id },
      { kind: 'mark', actor, target: t.id },
    ]),
    each((weapon, target) => ({ kind: 'pin', actor, weapon, target })),
    c.weapons.flatMap((_, weapon) =>
      BANDS.map((band): Action => ({ kind: 'suppress', actor, weapon, band })),
    ),
  ];
  return groups.map((g) => g.filter((a) => whyNot(b, a) === null)).filter((g) => g.length > 0);
}

/** Plays the crew's turn with orders drawn from their own stream; `before` sees each one coming. */
export function restlessTurn(
  b: Battle,
  rng: Rng,
  orders: Rng,
  before: (b: Battle, a: Action) => void = () => undefined,
): void {
  for (const c of b.combatants.filter((x) => x.side === 'party' && x.kind === 'operator')) {
    for (let i = 0; i < 3 && !b.winner && !roadExit(b); i++) {
      const groups = legalOrders(b, c);
      if (groups.length === 0) break;
      const group = nth(groups, orders.int(0, groups.length - 1));
      const order = nth(group, orders.int(0, group.length - 1));
      before(b, order);
      act(b, rng, order);
      settle(b, rng);
    }
  }
}

/** Plays a fight to its end or a round limit, with the crew on auto-resolve or restless. */
export function playOut(b: Battle, rng: Rng, orders: Rng | null, rounds = 30): void {
  toPartyTurn(b, rng);
  while (!b.winner && b.round <= rounds) {
    if (roadExit(b)) answerRoadExit(b, false);
    if (orders) {
      restlessTurn(b, rng, orders);
      advance(b, rng);
    } else autoResolve(b, rng, rounds);
  }
}

export interface Transcript {
  /** The log, the blows, who stands and how hurt, and where the RNG ended up, hashed. */
  hash: string;
  lines: string[];
}

/** Fights of one kind, a seed each, and what came of them all. */
export function transcript(kind: string, seeds: number, restless: boolean): Transcript {
  const hash = createHash('sha256');
  const lines: string[] = [];
  for (let i = 0; i < seeds; i++) {
    const rng = createRng(`${kind}-${i}`);
    const b = (KINDS[kind] as (rng: Rng) => Battle)(rng);
    playOut(b, rng, restless ? createRng(`${kind}-orders-${i}`) : null);
    const standing = b.combatants.map((c) => [
      c.id,
      c.status,
      c.band,
      c.hp,
      c.soak,
      c.strain?.taken ?? null,
      c.dayUses,
      c.weapons.map((w) => w.loaded),
    ]);
    hash.update(JSON.stringify([b.log, b.events, b.round, b.winner, standing, rng.state()]));
    lines.push(...b.log);
  }
  return { hash: hash.digest('hex').slice(0, 16), lines };
}
