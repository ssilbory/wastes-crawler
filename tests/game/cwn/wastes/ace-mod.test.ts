import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  aceOffers,
  aceStripProblem,
  buildAceMod,
} from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { modOffers } from '../../../../src/game/cwn/wastes/garage.ts';
import { removeMod, stripAceMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { upkeepPlan } from '../../../../src/game/cwn/wastes/mod-upkeep.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import {
  fittedMods,
  fittedTank,
  rigStats,
  workingMods,
} from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { tinyCtx } from './helpers.ts';
import { shop, tech } from './mod-helpers.ts';

const ace = (id: string, patch: Partial<Operator> = {}) =>
  tech(id, 1, { foci: [{ id: 'ace-driver', level: 2 }], skills: { drive: 1 }, ...patch });
type World = ReturnType<typeof shop>;
const rng = () => createRng('ace');
const build = (w: World, id: string) => buildAceMod(tinyCtx, w, id, 'scrap', rng());
const offer = (w: World, id: string) => aceOffers(tinyCtx, w).find((o) => o.mod.id === id);

describe('Ace Driver 2’s free mod on the rig (CWN 1.6.1; Sam’s call)', () => {
  it('is offered for the rent alone, to an Ace Driver with the skills', () => {
    const w = shop([ace('a')]);
    w.stash.components = 0;
    expect(offer(w, 'chassis-1')).toMatchObject({ dollars: 3500, days: 7, problem: null });
    expect(offer(w, 'chassis-2')?.problem).toBe('needs an Ace Driver with Fix-2 and Drive-1');
    w.rig.mods = ['chassis-1'];
    expect(offer(w, 'chassis-1')?.problem).toBe('Chassis I is already on it');
    w.position = { col: 2, row: 1 };
    expect(offer(w, 'engine-1')).toMatchObject({ dollars: 0, problem: 'there’s no garage here' });
    w.crew = [tech('b', 3, { foci: [{ id: 'ace-driver', level: 1 }], skills: { drive: 3 } })];
    expect(aceOffers(tinyCtx, w)).toEqual([]);
    expect(build(w, 'engine-1')).toBe('no such mod');
  });

  it('works while its driver is in the crew, with no upkeep', () => {
    const w = shop([ace('a'), tech('b', null)]);
    const mass = rigStats(tinyCtx, w).mass;
    expect(build(w, 'chassis-1')).toBeNull();
    expect(w.rig.ace).toEqual({ mod: 'chassis-1', driver: 'a' });
    expect([w.day, w.stash.components, w.rig.mods]).toEqual([8, 5, []]);
    expect(upkeepPlan(tinyCtx, w).mods).toEqual([]);
    expect(rigStats(tinyCtx, w).mass).toBeGreaterThan(mass);
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
    // The crew can't build it twice, and can build the tier above it.
    const problem = (id: string) => modOffers(tinyCtx, w).find((o) => o.mod.id === id)?.problem;
    expect(problem('chassis-1')).toBe('Chassis I is already on it');
    w.crew = w.crew.filter((o) => o.id !== 'a');
    expect([workingMods(w), fittedMods(w)]).toEqual([[], ['chassis-1']]);
    expect(rigStats(tinyCtx, w).mass).toBe(mass);
  });

  it('changes for another in a week, by the same driver if they can', () => {
    const w = shop([ace('a'), ace('b', { skills: { drive: 1, fix: 2 } })]);
    w.rig.ace = { mod: 'supplementary-tanks', driver: 'b' };
    w.rig.fuel = fittedTank(tinyCtx, w);
    expect(w.rig.fuel).toBe(30);
    expect(offer(w, 'supplementary-tanks')).toBeUndefined();
    expect(buildAceMod(tinyCtx, w, 'engine-1', 'bullets', rng())).toMatch(/bullets, and the rig/);
    expect(build(w, 'chassis-2')).toBe('Chassis II needs Chassis I');
    expect(build(w, 'engine-1')).toBeNull();
    expect(w.rig.ace).toEqual({ mod: 'engine-1', driver: 'b' });
    expect([w.day, w.rig.fuel]).toEqual([8, 10]);
    w.crew = [ace('a')];
    expect(build(w, 'chassis-1')).toBeNull();
    expect(w.rig.ace).toEqual({ mod: 'chassis-1', driver: 'a' });
  });

  it('comes off in a day, unless the next tier needs it, and holds up the tier it needs', () => {
    const w = shop([ace('a')]);
    const strip = () => stripAceMod(tinyCtx, w, rng());
    expect(strip()).toBe('the rig has no such mod');
    w.rig.ace = { mod: 'chassis-1', driver: 'a' };
    w.rig.mods = ['chassis-2'];
    expect(strip()).toBe('remove Chassis II first');
    w.rig.mods = [];
    expect(aceStripProblem(tinyCtx, w)).toBeNull();
    w.position = { col: 2, row: 1 };
    expect(strip()).toBeNull();
    expect(w.rig).not.toHaveProperty('ace');
    expect([w.day, w.stash.components]).toEqual([2, 5]);
    expect(w.log).toContain('The crew spends the day stripping Chassis I off the rig.');
    w.rig.mods = ['chassis-1'];
    w.rig.ace = { mod: 'chassis-2', driver: 'a' };
    expect(removeMod(tinyCtx, w, 'chassis-1', rng())).toBe('remove Chassis II first');
    w.rig.ace = { mod: 'gone', driver: 'a' };
    const bare = { ...tinyCtx, rules: structuredClone(tinyCtx.rules) };
    bare.rules.vehicles.rig.fittings = [];
    expect(stripAceMod(bare, w, rng())).toBe('it takes a garage or a Tool Rack');
    expect(strip()).toBeNull();
    expect(w.log).toContain('The crew spends the day stripping gone off the rig.');
    w.over = true;
    expect(strip()).toBe('the game is over');
    expect(build(w, 'engine-1')).toBe('the game is over');
  });
});
