// A fight no screen sets up yet, built by fight-harness.ts: the saved operators against a gang
// reinforced in rounds 2 and 3, at `#wheels` underground and by a motorcycle in round 4; or, at
// `#machines`, against machines to hack; or, at `#crowd`, the starter crew of seven against a little
// of everything, some hurt and some in cover; or, at `#teams`, `#waves` with every team move in force; or, at
// `#pins`, `#waves` with a pinner and a gun crew among the foes, and half of each side pinned.
import '../../src/main.ts';
import '../../src/ui/chrome/chrome.css';
import { render } from 'preact';
import type { Operator } from '../../src/data/schemas/cwn/index.ts';
import { act, type Action } from '../../src/game/cwn/combat/actions.ts';
import { toPartyTurn } from '../../src/game/cwn/combat/ai.ts';
import { settlePlans } from '../../src/game/cwn/combat/foe-plans.ts';
import { giveRoles } from '../../src/game/cwn/combat/roles.ts';
import { betterSpot } from '../../src/game/cwn/combat/spots.ts';
import { skirmishBattle } from '../../src/game/cwn/combat/skirmish.ts';
import { recruitStarterCrew } from '../../src/game/cwn/starter-crew.ts';
import type { Battle, Combatant } from '../../src/game/cwn/combat/types.ts';
import { foeAt, riders } from '../../src/game/cwn/wastes/road-fight.ts';
import type { Band } from '../../src/rules/cwn/bands.ts';
import { createRng } from '../../src/rules/rng.ts';
import { BattleView } from '../../src/ui/chrome/BattleView.tsx';
import { chromeRules, cwn, starterCrew, wastesCtx } from '../../src/ui/chrome/data.ts';
import { loadOperators } from '../../src/ui/chrome/storage.ts';

type Kind = 'npc' | 'creature' | 'machine';
const foes = (kind: Kind, id: string, count: number, from: number, band: Band = 'close') =>
  Array.from({ length: count }, (_, i): Combatant[] =>
    foeAt(wastesCtx, { kind, id, count: 1 } as never, from + i, band),
  ).flat();

const starters = (): Operator[] =>
  recruitStarterCrew(cwn, chromeRules, starterCrew, [], true).roster;

/** The seven and a drone against raiders and their chief, zombies, a summoner, and a machine. */
function crowd(b: Battle) {
  const crew = b.combatants.filter((c) => c.side === 'party');
  b.combatants = [
    ...crew,
    ...foes('machine', 'feral-roach', 1, 9).map((c): Combatant => ({
      ...c,
      ...{ name: 'Jin Park’s Roach', side: 'party', kind: 'drone', pilot: crew[3]?.id ?? null },
    })),
    ...foes('creature', 'cannibal-zombie', 2, 0, 'melee'),
    ...foes('creature', 'orc-raider', 3, 0),
    ...foes('machine', 'feral-roach', 1, 0),
    ...foes('creature', 'orc-warboss', 1, 0, 'far').map((c) => ({ ...c, boss: true })),
    ...foes('creature', 'street-summoner', 1, 0, 'far'),
    ...foes('npc', 'veteran-gang-gunman', 1, 0, 'far'),
  ];
  const set = (at: number, patch: Partial<Combatant>) => {
    const c = b.combatants[at];
    if (c) Object.assign(c, patch);
  };
  set(1, { hp: 2 });
  set(2, { band: 'far' });
  set(3, { band: 'far' });
  set(5, { status: 'mortal', hp: 0 });
  set(6, { band: 'melee', hp: 1 });
  set(13, { status: 'dead', hp: 0 });
  for (const at of [1, 3, 11, 17]) {
    const c = b.combatants[at];
    const spot = c && betterSpot(b, c, true);
    if (spot) c.spot = spot.id;
  }
  giveRoles(b, chromeRules.roles);
  settlePlans(b);
}

/** Three in a gang on a foe marked for them, one shielding another, and two holding. */
function teams(b: Battle) {
  const crew = b.combatants.filter((c) => c.kind === 'operator').map((c) => c.id);
  const foe = b.combatants.find((c) => c.side === 'enemy')?.id ?? '';
  for (const c of b.combatants) if (c.side === 'party') c.skills = { ...c.skills, shoot: 1 };
  const [a, c, d, e, f, g] = crew as [string, string, string, string, string, string];
  const orders: Action[] = [
    ...[a, c, d].map((actor): Action => ({ kind: 'gang-up', actor, weapon: 0, target: foe })),
    { kind: 'mark', actor: a, target: foe },
    { kind: 'shield', actor: c, target: d },
    { kind: 'hold', actor: e, weapon: 0, target: null },
    { kind: 'hold', actor: f, weapon: 0, target: foe },
    { kind: 'shield', actor: g, target: d },
  ];
  for (const o of orders) {
    const why = act(b, createRng('teams'), o);
    if (why) throw new Error(`${o.kind}: ${why}`);
  }
}

/** Three of the crew and four foes pinned, a gunman who means to pin, and an enforcer who means to rake. */
function pins(b: Battle) {
  const gunman = foes('npc', 'veteran-gang-gunman', 1, 50);
  const enforcer = foes('creature', 'vr-enforcer', 1, 0);
  b.combatants.splice(-2, 2, ...gunman, ...enforcer);
  giveRoles(b, chromeRules.roles);
  for (const c of enforcer) {
    const spot = betterSpot(b, c, true);
    if (spot) c.spot = spot.id;
  }
  settlePlans(b);
  const [crew, them] = (['party', 'enemy'] as const).map((side) =>
    b.combatants.filter((c) => c.side === side),
  ) as [Combatant[], Combatant[]];
  // The third of them has something to brace a gun on.
  const gunner = crew.filter((x) => x.kind === 'operator')[2];
  const spot = gunner && betterSpot(b, gunner, true);
  if (spot) gunner.spot = spot.id;
  for (const c of them.slice(0, 4)) c.pinned = { by: crew[0]?.id ?? '' };
  for (const c of crew.filter((x) => x.kind === 'operator').slice(1, 4))
    c.pinned = { by: gunman[0]?.id ?? '' };
}

const machines = location.hash === '#machines';
const wheels = location.hash === '#wheels';
const crowded = location.hash === '#crowd';
const rng = createRng('fight-5');
const operators: Operator[] = crowded ? starters() : loadOperators().operators;
const gang = [{ npc: 'gang-member', count: machines ? 1 : 10 }];
const battle = skirmishBattle(cwn, chromeRules, operators, gang, 'close', rng);
if (crowded) crowd(battle);
else if (machines) {
  battle.combatants.push(...foes('machine', 'feral-roach', 1, 20));
  battle.access = Object.fromEntries(operators.map((o) => [o.id, 9]));
} else {
  battle.waves = [2, 3].map((round) => ({
    round,
    combatants: foes('npc', 'gang-member', 4, round * 10),
  }));
  const biker = { kind: 'npc', id: 'gang-member', count: 1 } as never;
  const ride = { model: 'motorcycle', fittings: [], weapons: [], crew: 1 };
  if (wheels) {
    // A vehicle to come leaves the ground bare, as beginning such a fight does.
    delete battle.ground;
    battle.waves.push({
      round: 4,
      combatants: riders(wastesCtx, biker, ride, 1, 'close', { car: 0, foe: 40 }),
    });
  }
}
toPartyTurn(battle, rng);
if (location.hash === '#teams') teams(battle);
if (location.hash === '#pins') pins(battle);
render(
  <BattleView title="Raid" battle={battle} operators={operators} rng={rng} underground={wheels} />,
  document.body,
);
