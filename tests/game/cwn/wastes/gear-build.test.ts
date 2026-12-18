import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  buildGearMod,
  gearOffers,
  rentHere,
  stripProblem,
  type GearOffer,
} from '../../../../src/game/cwn/wastes/gear-build.ts';
import { stripGearMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { removeCyber } from '../../../../src/game/cwn/wastes/doc.ts';
import { setMods } from '../../../../src/game/cwn/wastes/modded-gear.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { drone, gearOf, inTown, modded, shop, tech, tinker } from './mod-helpers.ts';
import { townCtx } from './town.ts';

const rng = () => createRng('build');
const gunlink = { id: 'gunlink', complication: null };
type World = ReturnType<typeof inTown>;
const offer = (w: World, owner: string, kind: 'weapon' | 'armor' | 'drone' | 'cyber', id: string) =>
  gearOffers(townCtx, w, gearOf(w, owner, kind)).find((o) => o.mod.id === id) as GearOffer;

describe('drone mods at a rented garage (CWN 2.8.2, 3.8.2)', () => {
  const pilot = (patch: Partial<Operator> = {}) =>
    tech('p', 2, { drones: [drone()], ...patch, skills: { drive: 2, ...patch.skills } });

  it('cost a share of the drone and the rent, with a component from Fix-2 (Sam’s call)', () => {
    const w = inTown([pilot()]);
    // Four weeks' work for Fix-2/Drive-2, halved for working at nothing else.
    expect(offer(w, 'p', 'drone', 'redundant-systems')).toMatchObject({
      dollars: 500 + 14 * 500,
      components: 1,
      days: 14,
      problem: null,
      free: null,
    });
    expect(offer(w, 'p', 'drone', 'boosted-engine')).toMatchObject({ components: 0, days: 11 });
    w.stash.components = 0;
    expect(offer(w, 'p', 'drone', 'redundant-systems').problem).toBe('needs 1 special components');
    w.position = { col: 2, row: 1 };
    expect(offer(w, 'p', 'drone', 'boosted-engine')).toMatchObject({
      dollars: 250,
      problem: 'there’s no garage here',
    });
  });

  it('are cheaper with a Tinker, quicker with an assistant, and need both skills', () => {
    const w = inTown([pilot({ foci: [tinker(2)] }), tech('h', 0)]);
    expect(offer(w, 'p', 'drone', 'redundant-systems')).toMatchObject({
      dollars: 250 + 7 * 500,
      components: 0,
      days: 7,
    });
    w.crew = [pilot({ skills: { drive: 1 } })];
    expect(offer(w, 'p', 'drone', 'boosted-engine').problem).toBe(
      'needs a tech with Fix-1 and Drive-2',
    );
  });

  it('go on when the days are done, with the hit points they give', () => {
    const w = inTown([pilot()]);
    const { place } = gearOf(w, 'p', 'drone');
    expect(buildGearMod(townCtx, w, place, 'redundant-systems', 'bullets', rng())).toMatch(
      /bullets, and the rig holds/,
    );
    expect(buildGearMod(townCtx, w, place, 'redundant-systems', 'credits', rng())).toBe(
      'credits are no good out here',
    );
    expect(buildGearMod(townCtx, w, place, 'redundant-systems', 'scrap', rng())).toBeNull();
    expect(w).toMatchObject({ day: 15, stash: { components: 4 } });
    expect(w.crew[0]?.drones[0]).toMatchObject({
      hp: 10,
      mods: [{ id: 'redundant-systems', seq: 1, paid: 1 }],
    });
    expect(w.log.at(-1)).toBe('Day 15. Redundant Systems is done.');
    expect(offer(w, 'p', 'drone', 'redundant-systems').problem).toBe(
      'the Roach already has Redundant Systems',
    );
    // Stripped in a day, the drone loses them, and half the components come back, rounded up.
    expect(stripGearMod(townCtx, w, place, 'redundant-systems', rng())).toBeNull();
    expect(w.crew[0]?.drones[0]).toEqual(drone());
    expect(w).toMatchObject({ day: 16, stash: { components: 5 } });
    expect(w.log).toContain(
      "The crew spends the day stripping Redundant Systems off p's Roach, saving 1 special component.",
    );
  });

  it('leave out those that only make room for a fitting or gun', () => {
    const w = inTown([pilot()]);
    expect(gearOffers(townCtx, w, gearOf(w, 'p', 'drone')).map((o) => o.mod.id)).toEqual([
      'boosted-engine',
      'heavy-plating',
      'redundant-systems',
    ]);
  });

  it('take back the hit points they gave when stripped, never the last, so no one heals', () => {
    const hp = (start: number, days?: number) => {
      const w = inTown([pilot({ drones: [drone({ hp: start })] })]);
      const { place } = gearOf(w, 'p', 'drone');
      const now = () => w.crew[0]?.drones[0]?.hp;
      buildGearMod(townCtx, w, place, 'redundant-systems', 'scrap', rng());
      const fitted = now();
      if (days) setMods(w, place, [{ id: 'redundant-systems', days }]);
      stripGearMod(townCtx, w, place, 'redundant-systems', rng());
      return [fitted, now()];
    };
    expect(hp(8)).toEqual([10, 8]);
    expect(hp(3)).toEqual([5, 3]);
    expect(hp(3, 2)).toEqual([5, 3]);
    const w = inTown([pilot({ drones: [drone({ hp: 1, mods: [{ id: 'redundant-systems' }] })] })]);
    stripGearMod(townCtx, w, gearOf(w, 'p', 'drone').place, 'redundant-systems', rng());
    expect(w.crew[0]?.drones[0]?.hp).toBe(1);
  });

  it('heal no drone stripped to its last hit point when fitted again', () => {
    const w = inTown([pilot({ drones: [drone({ hp: 1, mods: [{ id: 'redundant-systems' }] })] })]);
    const { place } = gearOf(w, 'p', 'drone');
    stripGearMod(townCtx, w, place, 'redundant-systems', rng());
    expect(buildGearMod(townCtx, w, place, 'redundant-systems', 'scrap', rng())).toBeNull();
    expect(w.crew[0]?.drones[0]).toMatchObject({ hp: 1, mods: [{ id: 'redundant-systems' }] });
  });

  it('don’t go on a wrecked drone, though its mods can be stripped for parts', () => {
    const w = inTown([
      pilot({ drones: [drone({ hp: 0, mods: [{ id: 'redundant-systems' }] }), drone()] }),
    ]);
    const { place } = gearOf(w, 'p', 'drone');
    expect(offer(w, 'p', 'drone', 'boosted-engine').problem).toBe('the drone is wrecked');
    expect(stripGearMod(townCtx, w, place, 'boosted-engine', rng())).toBe('it has no such mod');
    // Nothing recorded as paid counts the list's components.
    expect(stripGearMod(townCtx, w, place, 'redundant-systems', rng())).toBeNull();
    expect(w.crew[0]?.drones.map((d) => d.hp)).toEqual([0, 8]);
    expect(w.stash.components).toBe(6);
  });

  it('are refused where they can’t be built', () => {
    const w = inTown([pilot()]);
    const { place } = gearOf(w, 'p', 'drone');
    const build = (at = place, id = 'boosted-engine') =>
      buildGearMod(townCtx, w, at, id, 'scrap', rng());
    expect(build(place, 'nope')).toBe('no such mod');
    expect(build({ ...place, at: 4 })).toBe('no such mod');
    expect(build(gearOf(w, 'p', 'weapon').place, 'customized')).toBe(
      'weapons and armor are worked on at camp',
    );
    expect(buildGearMod(townCtx, w, place, 'boosted-engine', 'scrap', rng(), true)).toBe(
      'no Cyberdoc can build that for free',
    );
    w.crew = [{ ...pilot({ drones: [drone({ mods: [{ id: 'nope' }] })] }) }];
    w.position = { col: 2, row: 1 };
    expect(build()).toBe('there’s no garage here');
    expect(buildGearMod(townCtx, w, place, 'boosted-engine', 'scrap', rng(), true)).toBe(
      'there’s no garage here',
    );
    expect(stripGearMod(townCtx, w, place, 'nope', rng())).toBe('there’s no garage here');
    w.position = { col: 3, row: 1 };
    expect(stripGearMod(townCtx, w, place, 'nope', rng())).toBeNull();
    expect(w.log).toContain("The crew spends the day stripping nope off p's Roach.");
    w.over = true;
    expect(build()).toBe('the game is over');
    expect(stripGearMod(townCtx, w, place, 'nope', rng())).toBe('the game is over');
  });
});

describe('cyber mods at a clinic (CWN 1.6.1, 3.6.6)', () => {
  const doc = (level: number) =>
    tech('d', 2, { foci: [{ id: 'cyberdoc', level }], skills: { heal: 2 } });
  const patient = (id = 'x') => tech(id, null, { cyber: [gunlink] });

  it('are built by the crew’s tech, for the rent as well', () => {
    const w = inTown([tech('d', 2, { skills: { heal: 1 } }), patient()]);
    expect(offer(w, 'x', 'cyber', 'targeting-processor')).toMatchObject({
      dollars: 7500 + 11 * 500,
      days: 11,
      problem: null,
      free: null,
    });
    const { place } = gearOf(w, 'x', 'cyber');
    expect(buildGearMod(townCtx, w, place, 'targeting-processor', 'scrap', rng())).toBeNull();
    expect(w.crew[1]?.cyber[0]?.mods).toEqual([{ id: 'targeting-processor', seq: 1, paid: 0 }]);
    w.position = { col: 1, row: 1 };
    expect(offer(w, 'x', 'cyber', 'low-maintenance').problem).toBe('there’s no clinic here');
    expect(rentHere(townCtx, w, 'drone')).toBe(500);
  });

  it('come free once a patient from a Cyberdoc 2 who could build them', () => {
    const w = inTown([doc(2), patient(), patient('y')]);
    w.stash.components = 0;
    const free = { by: 'd', dollars: 14 * 500 };
    expect(offer(w, 'x', 'cyber', 'low-maintenance')).toMatchObject({
      problem: 'needs 1 special components',
      free,
    });
    expect(offer(w, 'x', 'cyber', 'tailored-interface').free).toBeNull();
    const { place } = gearOf(w, 'x', 'cyber');
    const build = () => buildGearMod(townCtx, w, place, 'low-maintenance', 'scrap', rng(), true);
    const before = w.stash.scrap;
    expect(build()).toBeNull();
    expect(before - w.stash.scrap).toBeGreaterThanOrEqual(700);
    expect(w.cyberdocMods).toEqual(['x']);
    expect(w.crew[1]?.cyber[0]?.mods).toEqual([{ id: 'low-maintenance', seq: 1, paid: 0 }]);
    // Stripping it gives nothing back, nor another free one.
    expect(stripGearMod(townCtx, w, place, 'low-maintenance', rng())).toBeNull();
    expect(w.stash.components).toBe(0);
    expect(build()).toBe('needs 1 special components');
    expect(offer(w, 'y', 'cyber', 'low-maintenance').free).toEqual(free);
    w.crew[0] = doc(1);
    expect(offer(w, 'y', 'cyber', 'low-maintenance').free).toBeNull();
  });

  it('go when the implant comes out (Sam’s call)', () => {
    const w = inTown([
      tech('a', 1, { cyber: [{ ...gunlink, mods: [{ id: 'targeting-processor', paid: 0 }] }] }),
    ]);
    expect(
      removeCyber(townCtx, w, scriptedThen([6, 6], rng()), 'a', 'gunlink', 'scrap'),
    ).toBeNull();
    expect(w.crew[0]?.cyber).toEqual([]);
    expect(w.stash.implants).toEqual([{ id: 'gunlink' }]);
  });

  it('are lost with a patient who dies while the crew waits', () => {
    const w = inTown([tech('d', 2, { skills: { heal: 1 } }), patient()]);
    w.infected = ['x'];
    w.strain = { x: 99 };
    const { place } = gearOf(w, 'x', 'cyber');
    expect(buildGearMod(townCtx, w, place, 'targeting-processor', 'scrap', rng())).toBeNull();
    expect(w.crew.map((o) => o.id)).toEqual(['d']);
    expect(w.log.at(-1)).toMatch(/x is gone, and the work with them\./);
  });
});

describe('stripping weapon and armor mods at camp (Sam’s call)', () => {
  it('takes a day and a working Tool Rack, the mod another needs last', () => {
    const suit = {
      kind: 'armor' as const,
      id: 'street-leathers',
      quantity: 1,
      serial: 's',
      mods: [{ id: 'absorption-pads' }, { id: 'trauma-dampers' }],
    };
    const gun = modded('rifle', 'r', [{ id: 'predictive-guidance', paid: 3 }]);
    const w = shop([
      tech('a', 1, { inventory: [suit, gun], worn: 'street-leathers', wornSerial: 's' }),
    ]);
    const armor = gearOf(w, 'a', 'armor').place;
    w.rig.hp = 0;
    expect(stripGearMod(townCtx, w, armor, 'trauma-dampers', rng())).toBe(
      'it takes a working Tool Rack on the rig',
    );
    w.rig.hp = 10;
    expect(stripGearMod(townCtx, w, armor, 'absorption-pads', rng())).toMatch(
      /^remove Trauma Dampers first/,
    );
    expect(stripProblem(townCtx, w, armor, 'trauma-dampers')).toBeNull();
    expect(stripGearMod(townCtx, w, armor, 'trauma-dampers', rng())).toBeNull();
    expect(stripGearMod(townCtx, w, armor, 'absorption-pads', rng())).toBeNull();
    expect(w.day).toBe(3);
    expect(w.crew[0]).not.toHaveProperty('wornSerial');
    const before = w.stash.components;
    expect(
      stripGearMod(townCtx, w, gearOf(w, 'a', 'weapon').place, gun.mods[0]?.id ?? '', rng()),
    ).toBeNull();
    expect(w.stash.components).toBe(before + 2);
    expect(w.crew[0]?.inventory.map((i) => i.serial)).toEqual([undefined, undefined]);
    expect(w.log.join()).toContain('saving 2 special components');
  });
});
