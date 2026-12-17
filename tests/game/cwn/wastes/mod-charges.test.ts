import { describe, expect, it } from 'vitest';
import type { FittedMod, Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { skirmishBattle } from '../../../../src/game/cwn/combat/skirmish.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { harm, spend } from '../../../../src/game/cwn/crawl/hazards.ts';
import type { Crawl } from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite, leaveSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { passSteps } from '../../../../src/game/cwn/wastes/infection.ts';
import { restMods } from '../../../../src/game/cwn/wastes/mod-charges.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import {
  roadSkirmishBattle,
  roadSkirmishWorld,
} from '../../../../src/game/cwn/wastes/road-skirmish.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { rigDesign, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { scriptedRng as s } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { nth } from '../combat/helpers.ts';
import { atSite, crawlCtx, lead } from '../crawl/helpers.ts';
import { calm, crewOut, dice, rough, thugs } from './split-helpers.ts';
import { modded } from './mod-helpers.ts';

// What the combat mods have left between fights (vendor/cwn-srd/ 3.3.4, 3.4.5; an hour's rest).
const HEAT = 'thermal-charge';
const DRUGS = 'biostabilizing';
const kit = (heat: Partial<FittedMod> = {}, drugs: Partial<FittedMod> = {}): Partial<Operator> => ({
  inventory: [
    { kind: 'weapon', id: 'knife', quantity: 2 },
    modded('sword', 's1', [{ id: 'customized' }, { id: HEAT, ...heat }, { id: 'shock-burst' }]),
    modded('sword', 's2', [{ id: HEAT }]),
    {
      kind: 'armor',
      id: 'street-leathers',
      quantity: 1,
      serial: 'a1',
      mods: [{ id: DRUGS, ...drugs }],
    },
  ],
  worn: 'street-leathers',
  wornSerial: 'a1',
});
/** A crew on open ground, the first with the mods. */
const crew = (patch = kit(), ctx: WastesContext = calm): WastesWorld => {
  const w = crewOut(['a', 'b'], ctx);
  w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, ...patch, hp: 8 } : o));
  return w;
};
const usedOf = (w: WastesWorld, id: string, serial: string, owner = 'a') =>
  w.crew
    .find((o) => o.id === owner)
    ?.inventory.find((i) => i.serial === serial)
    ?.mods?.find((m) => m.id === id)?.used;
const one = (b: Battle, id = 'a') => b.combatants.find((c) => c.id === id) as Combatant;
/** Lights the first sword's cells, and drops the wearer, whose suit saves them on a 6. */
function wear(b: Battle) {
  b.turn = 'party';
  one(b).driving = false;
  const weapon = one(b).weapons.findIndex((x) => x.id === 'mod:s1');
  expect(act(b, s([]), { kind: HEAT, actor: 'a', weapon })).toBeNull();
  act(b, s([]), { kind: 'shock-burst', actor: 'a', weapon });
  one(b).aboard = null;
  hurt(b, s([3, 3]), one(b), 99, false);
  expect(one(b).status).toBe('stable');
}
const WORN = { times: 1, minutes: 60 };
const worn = (w: WastesWorld) => [usedOf(w, HEAT, 's1'), usedOf(w, DRUGS, 'a1')];

describe('used mods after a fight', () => {
  const met = (ctx = calm) => {
    const w = crew(kit(), ctx);
    w.encounter = thugs();
    return w;
  };

  it.each([
    ['won', 'party', false],
    ['lost', 'enemy', false],
    ['left by road', 'enemy', true],
  ] as const)('are kept on the gear when it is %s', (_how, winner, escaped) => {
    const w = met();
    const b = beginFight(calm, w, dice());
    wear(b);
    Object.assign(b, { winner, escaped });
    endFight(calm, w, b, dice('after'));
    expect(worn(w)).toEqual([WORN, WORN]);
    // Only what was used, and a Shock Burst is whole again next fight.
    expect(usedOf(w, HEAT, 's2')).toBeUndefined();
    expect(usedOf(w, 'shock-burst', 's1')).toBeUndefined();
    expect(w.frail.map((f) => f.id)).toContain('a');
  });

  it('are kept for one who fled, and unused gear is as it was', () => {
    const w = met();
    const b = beginFight(calm, w, dice());
    const before = structuredClone(nth(w.crew, 1).inventory);
    const weapon = one(b).weapons.findIndex((x) => x.id === 'mod:s1');
    b.turn = 'party';
    act(b, s([]), { kind: HEAT, actor: 'a', weapon });
    one(b).status = 'fled';
    b.winner = 'party';
    endFight(calm, w, b, dice('after'));
    expect(worn(w)).toEqual([WORN, undefined]);
    expect(nth(w.crew, 1).inventory).toEqual(before);
  });

  it('are kept from a night ambush, which comes after the night’s rest', () => {
    const w = crew(kit({ used: { times: 2, minutes: 60 } }), rough);
    // Two techs keep the mods up through the night.
    w.crew = w.crew.map((o) => ({ ...o, skills: { ...o.skills, fix: 4 } }));
    expect(spendNight(rough, w, dice(), { a: 'sleep', b: 'sleep' })).toBeNull();
    expect([w.encounter?.ambush, usedOf(w, HEAT, 's1')]).toEqual(['surprised', undefined]);
    const b = beginFight(rough, w, dice());
    wear(b);
    b.winner = 'party';
    endFight(rough, w, b, dice('after'));
    expect(worn(w)).toEqual([WORN, WORN]);
  });

  it('are kept from a fight in a site', () => {
    const w = atSite([lead(), nth(crew().crew, 0)].map((o, i) => ({ ...o, id: i ? 'a' : 'l' })));
    enterSite(crawlCtx, w);
    const foes = nth(crawlCtx.crawl.sites.at(-1)?.wanderers ?? [], 0);
    (w.crawl as Crawl).fight = { key: null, foes, sentry: null, rung: null, count: 1 };
    const b = beginCrawlFight(crawlCtx, w, dice());
    wear(b);
    b.winner = 'party';
    endCrawlFight(crawlCtx, w, b, dice('after'));
    expect(worn(w)).toEqual([WORN, WORN]);
  });

  it('are kept from a parting volley', () => {
    const w = met();
    w.rig.hp = 1;
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: 1 } : o));
    w.encounter = { ...thugs(), count: 12 };
    expect(driveOff(calm, w, dice('volley-1'))).toBeNull();
    expect(w.log).toContain("a's suit floods them with trauma drugs: stable.");
    expect(usedOf(w, DRUGS, 'a1')).toEqual(WORN);
  });

  it('come only to a second fight before they cool', () => {
    const w = crew(kit({ used: { times: 1, minutes: 12 } }));
    w.encounter = thugs();
    const b = beginFight(calm, w, dice());
    wear(b);
    b.winner = 'party';
    endFight(calm, w, b, dice('after'));
    expect(worn(w)).toEqual([{ times: 2, minutes: 60 }, WORN]);
    w.encounter = thugs();
    const next = beginFight(calm, w, dice());
    next.turn = 'party';
    const weapon = one(next).weapons.findIndex((x) => x.id === 'mod:s1');
    expect(act(next, s([]), { kind: HEAT, actor: 'a', weapon })).toBe(
      'the cells are cooling (60 min)',
    );
  });

  it('stay off the operator a practice fight was set up from', () => {
    const o = nth(crew().crew, 0);
    const before = structuredClone(o);
    const b = skirmishBattle(cwn, rules, [o], [{ npc: 'gang-member', count: 1 }], 'close', dice());
    wear(b);
    const w = roadSkirmishWorld(calm, [o], rigDesign(calm), dice());
    const ride = { model: 'motorcycle', fittings: [], weapons: [], crew: 1 };
    const gang = { kind: 'npc' as const, id: 'gang-member', ride, count: 1 };
    const road = roadSkirmishBattle(calm, w, [gang], 'close', dice());
    wear(road);
    expect(o).toEqual(before);
  });
});

describe('an hour’s rest', () => {
  const tired = (minutes = 60) =>
    kit({ used: { times: 2, minutes } }, { used: { times: 1, minutes } });

  it('counts down with the minutes in a site, whoever’s gear it is', () => {
    const w = atSite([lead(tired())]);
    enterSite(crawlCtx, w);
    w.crew = w.crew.map((o) => ({ ...o, ...tired() }));
    (w.crawl as Crawl).fight = null;
    spend(crawlCtx, w, dice(), 59);
    expect(worn(w)).toEqual([
      { times: 2, minutes: 1 },
      { times: 1, minutes: 1 },
    ]);
    // The way out takes an eighth off the day, already counted inside.
    const from = w.steps;
    (w.crawl as Crawl).fight = null;
    expect(leaveSite(crawlCtx, w)).toBeNull();
    expect(w.steps).toBeGreaterThan(from);
    expect(usedOf(w, HEAT, 's1')?.minutes).toBe(1);
    enterSite(crawlCtx, w);
    spend(crawlCtx, w, dice(), 1);
    expect(worn(w)).toEqual([undefined, undefined]);
    const [, sword] = nth(w.crew, 0).inventory;
    expect(sword?.mods).toEqual([{ id: 'customized' }, { id: HEAT }, { id: 'shock-burst' }]);
  });

  it('comes with any drive, walk, or work that takes an eighth of the day', () => {
    const w = crew(tired());
    passSteps(calm, w, 0);
    expect(usedOf(w, HEAT, 's1')?.minutes).toBe(60);
    passSteps(calm, w, 1);
    expect(worn(w)).toEqual([undefined, undefined]);
  });

  it('comes with a night at camp', () => {
    const w = crew(tired());
    w.steps = 8;
    expect(spendNight(calm, w, dice(), null)).toBeNull();
    expect(worn(w)).toEqual([undefined, undefined]);
  });

  it('leaves everyone else as they were', () => {
    const w = crew(tired());
    const [, b] = w.crew;
    restMods(w, 30);
    expect(w.crew[1]).toBe(b);
    expect(usedOf(w, DRUGS, 'a1')?.minutes).toBe(30);
  });
});

describe('used mods in a save', () => {
  it('round-trip, and an older save’s mods are fresh', () => {
    const w = crew(kit({ used: { times: 1, minutes: 25 } }));
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    const old = crew();
    expect(wastesWorldText(old)).not.toContain('"used"');
    expect(readWastesSlot(wastesWorldText(old))).toEqual({ kind: 'world', world: old });
    nth(old.crew, 0).inventory = kit({ used: { times: 0, minutes: 5 } })
      .inventory as Operator['inventory'];
    expect(readWastesSlot(wastesWorldText(old)).kind).toBe('unreadable');
  });
});

describe('Biostabilizing in a trap (3.3.4, 2.5.1)', () => {
  const inSite = (patch = kit()) => {
    const w = atSite([lead({ skills: {} }), { ...nth(crew(patch).crew, 0), name: 'Ana' }]);
    nth(w.crew, 0).id = 'l';
    return w;
  };

  it('stabilizes the wearer, Frail, and the suit needs its hour', () => {
    const w = inSite();
    harm(crawlCtx, w, s([3, 3]), 'a', 99);
    expect(w.crew.find((o) => o.id === 'a')?.hp).toBe(1);
    expect(w.frail).toEqual([{ id: 'a', tried: false }]);
    expect(w.log.at(-1)).toBe('Ana goes down, and their suit stabilizes them. Ana is Frail.');
    expect(usedOf(w, DRUGS, 'a1')).toEqual(WORN);
    // Frail, they die without a try.
    harm(crawlCtx, w, s([]), 'a', 99);
    expect(w.crew.map((o) => o.id)).toEqual(['l']);
  });

  it('leaves them to the medic when it fails', () => {
    const w = inSite();
    w.crew = w.crew.map((o) => (o.id === 'l' ? { ...o, skills: { heal: 4 } } : o));
    harm(crawlCtx, w, s([1, 1, 6, 6]), 'a', 99);
    expect(w.log).toContain('Ana goes down, and their suit’s trauma drugs do nothing.');
    expect(w.log.at(-1)).toMatch(/stabilizes them\. Ana is Frail\.$/);
    expect(usedOf(w, DRUGS, 'a1')).toEqual(WORN);
  });
});
