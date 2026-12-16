import { describe, expect, it } from 'vitest';
import type { Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { aceOffers, buildAceMod } from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { bedRest, therapy } from '../../../../src/game/cwn/wastes/clinic.ts';
import { programs, writeProgram } from '../../../../src/game/cwn/wastes/codesmith.ts';
import { cyberShelf, install } from '../../../../src/game/cwn/wastes/doc.ts';
import { buildMod, modOffers } from '../../../../src/game/cwn/wastes/garage.ts';
import { buildGearMod, gearOffers } from '../../../../src/game/cwn/wastes/gear-build.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { identify, study } from '../../../../src/game/cwn/wastes/magic-items.ts';
import { ritualSummon } from '../../../../src/game/cwn/wastes/spirits.ts';
import { strainSlack } from '../../../../src/game/cwn/wastes/strain.ts';
import { newWastesWorld, workingMods } from '../../../../src/game/cwn/wastes/world.ts';
import { mage, summoner } from '../mage-fixture.ts';
import { operator } from './helpers.ts';
import { drone, gearOf } from './mod-helpers.ts';
import { away, calm, dice, fightTo, splitCrew, thugs } from './split-helpers.ts';
import { townContent, townCtx } from './town.ts';

// The Infected turn once past their maximum Strain (Sam's call, 8f2), perhaps partway through this.

/** A crew in town, the first of them Infected and about to turn at the next shift's end. */
function turning(first: Operator, ...rest: Operator[]): WastesWorld {
  const w = newWastesWorld(townCtx, [first, ...rest], dice(), true);
  w.position = { col: 3, row: 1 };
  w.steps = 1;
  Object.assign(w.stash, { scrap: 100_000, components: 20 });
  w.infected = [first.id];
  w.strain = { [first.id]: strainSlack(townCtx, w, first) };
  return w;
}

/** The town's map, with foes at a rig parked outside it every night. */
const raided = {
  ...townCtx,
  content: {
    ...townContent,
    maps: townContent.maps.map((m) => ({
      ...m,
      encounterOdds: { road: 1, ordinary: 1, dangerous: 1 },
    })),
  },
};

const wolf = { id: 'wolf', name: 'Wolf', form: 'physical-form-i', powers: ['violent-will'] };
const scribe = () => mage({ id: 'a', name: 'a' });
const shelved = (w: WastesWorld) => cyberShelf(townCtx, w)[0]?.id ?? '';

/** What each gives the one who turned, with what they'd need for it, and what it is called. */
const acts: {
  what: string;
  who: () => Operator;
  ready?: (w: WastesWorld) => void;
  act: (w: WastesWorld) => string | null;
  before: string;
}[] = [
  {
    what: 'therapy',
    who: () => operator('a', { alienation: 5 }),
    act: (w) => therapy(townCtx, w, dice(), 'a', 'scrap'),
    before: 'the week of therapy was over',
  },
  {
    what: 'writing a program',
    who: () => operator('a', { skills: { program: 1 } }),
    act: (w) => writeProgram(townCtx, w, dice(), 'a', programs(townCtx)[0]?.id ?? ''),
    before: 'Activate was written',
  },
  {
    what: 'a ritual',
    who: () => summoner({ id: 'a', name: 'a', level: 3, designs: [wolf] }),
    act: (w) => ritualSummon(townCtx, w, 'a', 'wolf'),
    before: 'the ritual was done',
  },
  {
    what: 'surgery',
    who: () => operator('a'),
    act: (w) => install(townCtx, w, dice(), 'a', shelved(w), false, [], 'scrap'),
    before: 'they were back on their feet',
  },
  {
    what: 'a grimoire',
    who: scribe,
    ready: (w) => {
      w.stash.grimoires = [{ uid: 'g1', spell: 'curse', studied: { a: 3 } }];
    },
    act: (w) => study(townCtx, w, 'a', 'g1'),
    before: 'the shift’s study was done',
  },
  {
    what: 'identifying an item',
    who: scribe,
    ready: (w) => {
      const item = { item: 'x', identified: false, linked: null, charges: null };
      w.stash.magic = [{ ...item, uid: 'm1' }];
    },
    act: (w) => identify(townCtx, w, 'a', 'm1'),
    before: 'the study was done',
  },
];

describe.each(acts)('turning partway through $what', ({ who, ready, act, before }) => {
  /** Nothing is gained, and nothing is kept of the one who turned. */
  const nothing = (w: WastesWorld) => {
    expect(w.crew.some((o) => o.id === 'a')).toBe(false);
    expect([w.spirits, w.summonEffort.a, w.effort.a, w.strain.a]).toEqual([
      [],
      undefined,
      undefined,
      undefined,
    ]);
    expect(w.stash.grimoires.every((g) => Object.keys(g.studied).length === 0)).toBe(true);
    expect(w.stash.magic.every((m) => !m.identified)).toBe(true);
    expect(w.log.at(-1)).toBe(`a turned before ${before}.`);
  };

  it('ends it, and the crew goes on', () => {
    const w = turning(who(), operator('b'));
    ready?.(w);
    const b = structuredClone(w.crew[1]);
    expect(act(w)).toBeNull();
    nothing(w);
    expect([w.over, w.crew]).toEqual([false, [{ ...b, hp: b?.maxHp }]]);
  });

  it('ends the game with no one left', () => {
    const w = turning(who());
    ready?.(w);
    expect(act(w)).toBeNull();
    nothing(w);
    expect([w.over, w.crew]).toEqual([true, []]);
  });

  it('leaves play with those at the rig when that was the whole party', () => {
    const w = turning(who(), operator('b'));
    expect(leaveRig(townCtx, w, { stay: ['b'] })).toBeNull();
    const gear = { magic: w.stash.magic, grimoires: w.stash.grimoires };
    ready?.(w);
    if (w.away) {
      w.away.finds = { ...w.away.finds, ...structuredClone(w.stash), cargo: [] };
      delete (w.away.finds as { bullets?: number }).bullets;
    }
    Object.assign(w.stash, gear);
    expect(act(w)).toBeNull();
    nothing(w);
    expect([w.over, w.away, w.crew.map((o) => o.id)]).toEqual([false, null, ['b']]);
  });
});

describe('someone else turning meanwhile', () => {
  it('loses a mage none of their study', () => {
    const w = turning(operator('a'), mage({ id: 'm', name: 'Mo' }));
    w.stash.grimoires = [{ uid: 'g1', spell: 'curse', studied: { a: 1 } }];
    expect(study(townCtx, w, 'm', 'g1')).toBeNull();
    expect(w.crew.map((o) => o.id)).toEqual(['m']);
    expect(w.stash.grimoires[0]?.studied).toEqual({ m: 1 });
    const last = turning(operator('a'), mage({ id: 'm', name: 'Mo' }));
    last.stash.grimoires = [{ uid: 'g1', spell: 'curse', studied: { a: 1, m: 3 } }];
    expect(study(townCtx, last, 'm', 'g1')).toBeNull();
    expect(last.stash.grimoires[0]?.studied).toEqual({});
    expect(last.crew[0]?.spells).toContain('curse');
  });
});

describe('bed rest', () => {
  it('cures only the Frail who lived through it', () => {
    const w = turning(operator('a'), operator('b'));
    w.frail = [{ id: 'a', tried: false }];
    expect(bedRest(townCtx, w, dice())).toBeNull();
    expect(w.log.at(-1)).toMatch(/^Day \d+\. No one Frail is left to cure\.$/);
    const both = turning(operator('a'), operator('b'));
    both.frail = ['a', 'b'].map((id) => ({ id, tried: false }));
    expect(bedRest(townCtx, both, dice())).toBeNull();
    expect(both.frail).toEqual([]);
    expect(both.log.at(-1)).toContain('cures the crew');
    const all = turning(operator('a'));
    all.frail = [{ id: 'a', tried: false }];
    expect(bedRest(townCtx, all, dice())).toBeNull();
    expect([all.over, all.log.join().includes('cures')]).toEqual([true, false]);
  });
});

describe('a mod whose builder turns', () => {
  const tech = (id: string, patch: Partial<Operator> = {}) =>
    operator(id, { skills: { fix: 3, drive: 3 }, ...patch });
  const left = (w: WastesWorld) => w.log.at(-1);

  it('is never finished on the rig, unless someone else can', () => {
    const build = (...crew: Operator[]) => {
      const w = turning(tech('a'), ...crew);
      const id = modOffers(townCtx, w).find((o) => !o.problem)?.mod.id ?? '';
      const rig = structuredClone(w.rig);
      expect(buildMod(townCtx, w, id, 'scrap', dice())).toBeNull();
      return { w, id, rig };
    };
    const { w, rig } = build(operator('b', { skills: {} }));
    expect(w.rig.mods).toEqual(rig.mods);
    expect([w.rig.backlog, w.rig.paid, w.rig.seq]).toEqual([
      rig.backlog,
      rig.mods.map(() => expect.any(Number)),
      rig.mods.map(() => expect.any(Number)),
    ]);
    expect(left(w)).toMatch(/^Day \d+\. No one is left who can finish .+\.$/);
    expect(left(build().w)).toMatch(/No one is left/);
    const helped = build(tech('b'));
    expect(helped.w.rig.mods).toContain(helped.id);
    expect(left(helped.w)).toMatch(/is done\.$/);
  });

  it('is never finished on a drone', () => {
    const w = turning(tech('a'), operator('b', { skills: {}, drones: [drone()] }));
    const gear = gearOf(w, 'b', 'drone');
    const offer = gearOffers(townCtx, w, gear).find((o) => !o.problem);
    expect(buildGearMod(townCtx, w, gear.place, offer?.mod.id ?? '', 'scrap', dice())).toBeNull();
    expect(gearOf(w, 'b', 'drone').target.mods).toEqual([]);
    expect(left(w)).toMatch(/No one is left who can finish/);
  });

  it('is never finished as an Ace Driver’s free one', () => {
    const ace = tech('a', { foci: [{ id: 'ace-driver', level: 2 }] });
    const w = turning(ace, tech('b'));
    const id = aceOffers(townCtx, w).find((o) => !o.problem)?.mod.id ?? '';
    expect(buildAceMod(townCtx, w, id, 'scrap', dice())).toBeNull();
    expect(w.rig.ace).toBeUndefined();
    expect(left(w)).toMatch(/^a turned before .+ was done\.$/);
  });

  it('is finished as the free one of another Ace Driver who can', () => {
    const ace = (id: string) => tech(id, { foci: [{ id: 'ace-driver', level: 2 }] });
    const w = turning(ace('a'), operator('c'), ace('b'));
    const id = aceOffers(townCtx, w).find((o) => !o.problem)?.mod.id ?? '';
    expect(buildAceMod(townCtx, w, id, 'scrap', dice())).toBeNull();
    expect(w.crew.map((o) => o.id)).toEqual(['c', 'b']);
    expect([w.rig.ace, workingMods(w).includes(id)]).toEqual([{ mod: id, driver: 'b' }, true]);
    expect(left(w)).toMatch(/is done\.$/);
  });
});

describe('a walking party’s drone mod, with foes at the rig by the time it is due', () => {
  const tech = (id: string) => operator(id, { skills: { fix: 3, drive: 3 } });
  /** What b's drone has in the end, the mod asked for, and the last of the log. */
  const build = (sick: string[], a: Operator, c: Operator) => {
    const w = turning(a, operator('b', { skills: {}, drones: [drone()] }), c);
    w.infected = sick;
    w.position = { col: 3, row: 2 };
    expect(leaveRig(raided, w, { stay: ['c'] })).toBeNull();
    w.position = { col: 3, row: 1 };
    Object.assign(away(w).finds, { scrap: 100_000, components: 20 });
    const gear = gearOf(w, 'b', 'drone');
    const id = gearOffers(raided, w, gear).find((o) => !o.problem)?.mod.id ?? '';
    expect(buildGearMod(raided, w, gear.place, id, 'scrap', dice())).toBeNull();
    expect(w.encounter?.group).toBe('rig');
    return { mods: gearOf(w, 'b', 'drone').target.mods.map((m) => m.id), id, log: w.log.at(-1) };
  };

  it('is finished by the party’s tech', () => {
    const { mods, id, log } = build([], tech('a'), operator('c', { skills: {} }));
    expect(mods).toEqual([id]);
    expect(log).toMatch(/is done\.$/);
  });

  it('is not finished by a tech at the rig once the party’s own turns', () => {
    const { mods, log } = build(['a'], tech('a'), tech('c'));
    expect(mods).toEqual([]);
    expect(log).toMatch(/No one is left who can finish/);
  });
});

describe('the last of those at the rig turning as they go for a beaten party', () => {
  it('loses the game, with no one to bring it in', () => {
    const w = splitCrew(['c']);
    Object.assign(w, { infected: ['c'], strain: { c: 99 }, encounter: thugs() });
    fightTo(calm, w, 'enemy', { a: 'down', b: 'down' });
    expect([w.crew.map((o) => o.id), w.over, w.day]).toEqual([['a', 'b'], true, 2]);
    expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
  });
});
