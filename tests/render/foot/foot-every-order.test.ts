import { describe, expect, it } from 'vitest';
import { whyNot, type Action } from '../../../src/game/cwn/combat/actions.ts';
import { toPartyTurn, advance } from '../../../src/game/cwn/combat/ai.ts';
import { DRONE_VERBS } from '../../../src/game/cwn/combat/hacking.ts';
import type { Battle, Combatant } from '../../../src/game/cwn/combat/types.ts';
import { targets } from '../../../src/render/cwn-commands.ts';
import {
  coverShown,
  droneRows,
  kitRows,
  moreTabs,
  type MoreTab,
} from '../../../src/render/foot/foot-more.ts';
import { rowForKey, shownRows } from '../../../src/render/foot/foot-list.ts';
import type { Picked } from '../../../src/render/foot/foot-orders.ts';
import { canTake, pressOn } from '../../../src/render/foot/foot-pick.ts';
import { createRng, type Rng } from '../../../src/rules/rng.ts';
import { KINDS } from '../../game/cwn/combat/seeded-fights.ts';
import { legalOrders, restlessTurn } from '../../game/cwn/combat/seeded-play.ts';
import { battle, fighter, foe, knife, weapon } from '../../game/cwn/combat/helpers.ts';
import { ground } from './setup.ts';

/** Every order the engine would take from an operator on foot now. */
function legal(b: Battle, c: Combatant): Action[] {
  const actor = c.id;
  const all = b.combatants;
  const more: Action[] = [
    { kind: 'hasten', actor },
    ...c.wands.flatMap((_, wand) =>
      all.map((t): Action => ({ kind: 'wand', actor, wand, target: t.id })),
    ),
    ...DRONE_VERBS.flatMap((verb) =>
      all.flatMap((t) =>
        [true, false].map((free): Action => ({ kind: 'hack', actor, verb, target: t.id, free })),
      ),
    ),
    ...all.flatMap((m) =>
      all.map((t): Action => ({ kind: 'command', actor, machine: m.id, target: t.id })),
    ),
    ...all.flatMap((s): Action[] => [
      { kind: 'banish', actor, spirit: s.id },
      { kind: 'dispel-spirit', actor, spirit: s.id },
      { kind: 'drone-move', actor, drone: s.id, toward: true },
      { kind: 'drone-move', actor, drone: s.id, toward: false },
    ]),
  ];
  return [...legalOrders(b, c).flat(), ...more.filter((a) => whyNot(b, a) === null)];
}

const key = (a: Action) => JSON.stringify(Object.entries(a).sort(([x], [y]) => (x < y ? -1 : 1)));

/** Everything pressing about the scene, switching weapons, and opening More brings up, by order. */
function offered(b: Battle, c: Combatant, most: number): Set<string> {
  const picks: Picked[] = b.combatants.flatMap((x): Picked[] => {
    const to = pressOn(b, c, x.id);
    return to && to.kind !== 'act' ? [to] : [];
  });
  const spots = (b.ground?.spots ?? [])
    .filter((s) => canTake(b, c, s.id))
    .map((s): Picked => ({ kind: 'spot', id: s.id }));
  const rows = [
    ...[...picks, ...spots].flatMap((p) =>
      c.weapons.flatMap((_, hand) => {
        const t = p.kind === 'foe' ? b.combatants.find((x) => x.id === p.id) : targets(b)[0];
        return shownRows(b, c, p, t, hand, most);
      }),
    ),
    ...kitRows(b, c),
    ...coverShown(b, c),
    ...targets(b).flatMap((t) => droneRows(b, c, t)),
    ...droneRows(b, c, undefined),
  ];
  return new Set(rows.filter((r) => r.why === null).map((r) => key(r.action)));
}

/** The panels that pick their own targets, reused whole behind a tab each. */
const PANELS: Partial<Record<Action['kind'], MoreTab>> = {
  hack: 'hack',
  cast: 'spells',
  hasten: 'spells',
  wand: 'spells',
  summon: 'summons',
  banish: 'summons',
  'dispel-spirit': 'summons',
  reflexes: 'arts',
  conjure: 'arts',
};

function check(b: Battle, c: Combatant, seen: Set<string>) {
  const shown = offered(b, c, 3);
  const tabs = moreTabs(b, c).map((t) => t.key);
  for (const a of legal(b, c)) {
    seen.add(a.kind);
    const tab = PANELS[a.kind];
    if (tab) expect(tabs, `${a.kind} has its tab`).toContain(tab);
    else expect(shown.has(key(a)), key(a)).toBe(true);
  }
}

/** Free cover can be taken from More alone, by keyboard, and the best of it with its own key. */
function checkCover(b: Battle, c: Combatant) {
  const open = legalOrders(b, c)
    .flat()
    .filter((a) => a.kind === 'take-spot');
  expect(
    coverShown(b, c)
      .map((r) => key(r.action))
      .sort(),
  ).toEqual(open.map(key).sort());
  const seven = rowForKey(b, c, { kind: 'self' }, targets(b)[0], 0, '7');
  if (seven?.why === null) expect(['cover', 'take-spot']).toContain(seven.action.kind);
  else if (!c.spot) expect(open).toEqual([]);
}

function play(b: Battle, rng: Rng, orders: Rng, seen: Set<string>) {
  toPartyTurn(b, rng);
  while (!b.winner && b.round <= 8) {
    restlessTurn(b, rng, orders, () => {
      for (const c of b.combatants)
        if (c.side === 'party' && c.kind === 'operator' && c.status === 'up') {
          check(b, c, seen);
          checkCover(b, c);
        }
    });
    advance(b, rng);
  }
}

describe('every order of a fight on foot', () => {
  it('can be given from the scene or from More, all through seeded fights', () => {
    const seen = new Set<string>();
    const grounds = Object.keys(KINDS).filter((kind) => kind.endsWith(' on ground'));
    expect(grounds.length).toBeGreaterThan(2);
    for (const kind of ['foot', 'hired', 'dungeon', 'magic', 'undead', 'spirits', ...grounds])
      for (let i = 0; i < 2; i++) {
        const rng = createRng(`offered-${kind}-${i}`);
        play((KINDS[kind] as (rng: Rng) => Battle)(rng), rng, createRng(`${kind}-${i}`), seen);
      }
    // The fights bring up enough kinds of order for this to mean something.
    expect([...seen].sort()).toEqual(
      expect.arrayContaining([
        ...['attack', 'cast', 'charge', 'conjure', 'cover', 'first-aid', 'move', 'reflexes'],
        ...['reload', 'shock-burst', 'take-spot', 'thermal-charge', 'total-defense', 'withdraw'],
        ...['gang-attack', 'gang-up', 'hold', 'mark', 'shield'],
      ]),
    );
  }, 60_000);

  it('covers drones, held machines, hacking, wands, and spirits too', () => {
    const verbs = { hijack: { name: 'Hijack', access: 0, checkMod: 0 } };
    const kit = { cpu: 3, verbs, program: 2, int: 1, penalty: 0, hacker: true };
    const gun = weapon({ burst: true, magazine: 20, loaded: 2 });
    const c = fighter('c', { kit, weapons: [gun, knife()] });
    const machine = (id: string, patch: Partial<Combatant>) =>
      foe(id, { kind: 'machine', hackable: true, ...patch });
    const b = battle([
      c,
      fighter('d1', { kind: 'drone', pilot: 'c', name: "c's Roach" }),
      fighter('d2', { kind: 'drone', pilot: 'c' }),
      fighter('d3', { kind: 'drone', pilot: 'c', band: 'far' }),
      fighter('held', { kind: 'machine', hijackedBy: 'c' }),
      fighter('down', { status: 'mortal' }),
      machine('m', {}),
      foe('f'),
    ]);
    const seen = new Set<string>();
    check(b, c, seen);
    expect([...seen]).toEqual(
      expect.arrayContaining(['command', 'drone-attack', 'drone-move', 'first-aid', 'hack']),
    );
  });

  it('covers pins and covering fire, over every band', () => {
    const auto = weapon({ burst: true, suppress: 'braced', range: { normal: 100, max: 300 } });
    const c = fighter('c', { spot: 'wall', weapons: [knife(), auto] });
    const b = battle([c, foe('near'), foe('far', { band: 'far' })], { ground: ground() });
    const seen = new Set<string>();
    check(b, c, seen);
    expect([...seen]).toEqual(expect.arrayContaining(['pin', 'suppress']));
  });
});
