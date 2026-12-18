import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { buildMod, modOffers } from '../../../../src/game/cwn/wastes/garage.ts';
import { removeMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { camp, refuel, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { brokenDown, keptUp, modSlots, upkeep } from '../../../../src/game/cwn/wastes/upkeep.ts';
import {
  factorySlots,
  fittedTank,
  newWastesWorld,
  rigDesign,
  rigStats,
  rigTank,
  workingMods,
  type WastesContext,
} from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { atSite, crawlCtx } from '../crawl/helpers.ts';
import { operator, tinyCtx } from './helpers.ts';

const tech = (patch: Partial<Operator> = {}) =>
  operator('t', { skills: { fix: 1, drive: 1 }, ...patch });
const at = (ops = [tech()], ctx: WastesContext = tinyCtx) => {
  const w = newWastesWorld(ctx, ops, createRng('g'));
  // A rig with no mods yet, its tank full.
  w.rig.mods = [];
  w.rig.factory = [];
  w.rig.fuel = rigTank(ctx, w);
  w.stash.components = 3;
  w.stash.scrap = 2000;
  return w;
};
const offer = (w: ReturnType<typeof at>, id: string) =>
  modOffers(tinyCtx, w).find((o) => o.mod.id === id);

describe('the garage (CWN 2.8.2, 3.9.4)', () => {
  it('prices a mod and its days of rent, and says what stands in the way', () => {
    const w = at();
    expect(offer(w, 'chassis-1')).toMatchObject({
      dollars: 1875 + 500 * 7,
      days: 7,
      problem: null,
    });
    expect(offer(w, 'chassis-2')?.problem).toBe('needs a tech with Fix-2 and Drive-1');
    expect(offer(w, 'reinforced-chassis')?.problem).toBe('needs a tech with Fix-2 and Drive-1');
    expect(offer(w, 'engine-2')?.problem).toBe('needs a tech with Fix-2 and Drive-1');
    w.stash.components = 0;
    expect(offer(w, 'chassis-1')?.problem).toBe('needs 1 special components');
    expect(offer(w, 'extra-seating')?.problem).toBeNull();
    w.position = { col: 2, row: 1 };
    expect(offer(w, 'extra-seating')?.problem).toBe('there’s no garage here');
  });

  it('prices a Tinker’s mods at half the dollars, one component fewer at Tinker 2 (1.6.1)', () => {
    const tinker = (level: number) => tech({ foci: [{ id: 'tinker', level }] });
    const one = at([tinker(1)]);
    expect(offer(one, 'chassis-1')).toMatchObject({ dollars: 938 + 500 * 7, components: 1 });
    const two = at([tinker(2)]);
    // Fix-1 counts as Fix-2 for Chassis II, which still needs Chassis I first.
    expect(offer(two, 'chassis-2')).toMatchObject({
      components: 1,
      problem: 'Chassis II needs Chassis I',
    });
    two.stash.components = 1;
    expect(buildMod(tinyCtx, two, 'chassis-1', 'scrap', createRng('d'))).toBeNull();
    expect(two.stash.components).toBe(1);
  });

  it('refunds half the components paid, none for a Tinker’s free one or a factory mod', () => {
    const w = at([tech({ foci: [{ id: 'tinker', level: 2 }] })]);
    w.rig.mods = ['chassis-1'];
    w.rig.factory = ['chassis-1'];
    expect(buildMod(tinyCtx, w, 'engine-1', 'scrap', createRng('d'))).toBeNull();
    expect(buildMod(tinyCtx, w, 'chassis-2', 'scrap', createRng('d'))).toBeNull();
    // Engine I cost nothing at Tinker 2, Chassis II one of its two.
    expect(w.rig).toMatchObject({ mods: ['chassis-1', 'engine-1', 'chassis-2'], paid: [1, 0, 1] });
    expect(w.stash.components).toBe(2);
    expect(removeMod(tinyCtx, w, 'engine-1', createRng('d'))).toBeNull();
    expect(w.rig.paid).toEqual([1, 1]);
    expect(w.stash.components).toBe(2);
    expect(removeMod(tinyCtx, w, 'chassis-2', createRng('d'))).toBeNull();
    expect(w.stash.components).toBe(3);
    expect(removeMod(tinyCtx, w, 'chassis-1', createRng('d'))).toBeNull();
    expect(w.rig).toMatchObject({ mods: [], factory: [], paid: [] });
    expect(w.stash.components).toBe(3);
  });

  it('won’t overload the rig, and an assistant halves the time', () => {
    const w = at([tech({ skills: { fix: 3, drive: 3 } }), operator('b', { skills: { fix: 0 } })]);
    expect(offer(w, 'reinforced-chassis')?.problem).toBe("14 Mass is more than the Truck's 12");
    expect(offer(w, 'chassis-1')).toMatchObject({ days: 4 });
  });

  it('builds a mod: paid, components spent, the rig laid up for the days', () => {
    const w = at();
    expect(buildMod(tinyCtx, w, 'nope', 'scrap', createRng('d'))).toBe('no such mod');
    expect(buildMod(tinyCtx, w, 'chassis-2', 'scrap', createRng('d'))).toBe(
      'needs a tech with Fix-2 and Drive-1',
    );
    expect(buildMod(tinyCtx, w, 'chassis-1', 'bullets', createRng('d'))).toBe(
      "that's 5375 bullets, and the rig holds 0",
    );
    expect(buildMod(tinyCtx, w, 'chassis-1', 'scrap', createRng('d'))).toBeNull();
    expect(w).toMatchObject({ day: 8, stash: { scrap: 2000 - 538 - 100, components: 2 } });
    // Chassis I's 5 new HP are mended at camp during the week, at 20 scrap an HP.
    expect(w.rig.hp).toBe(40);
    expect(w.rig.mods).toEqual(['chassis-1']);
    expect(rigStats(tinyCtx, w).mass).toBe(17);
    expect(w.log.at(-1)).toBe('Day 8. Chassis I is done.');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(buildMod(tinyCtx, w, 'engine-1', 'scrap', createRng('d'))).toBe(
      'deal with the encounter first',
    );
    w.over = true;
    expect(buildMod(tinyCtx, w, 'engine-1', 'scrap', createRng('d'))).toBe('the game is over');
  });

  it('fits Supplementary Tanks for three days on a tank', () => {
    const w = at();
    expect(buildMod(tinyCtx, w, 'supplementary-tanks', 'scrap', createRng('d'))).toBeNull();
    expect(rigTank(tinyCtx, w)).toBe(30);
    expect(refuel(tinyCtx, w, 'scrap')).toBeNull();
    expect(w.rig.fuel).toBe(30);
  });

  it('fills a tank out of upkeep to its fitted size, the size stripping keeps', () => {
    const w = at();
    w.rig.mods = ['supplementary-tanks'];
    w.rig.backlog = { 'supplementary-tanks': 8 };
    w.rig.fuel = w.rig.spare = 0;
    expect([rigTank(tinyCtx, w), fittedTank(tinyCtx, w)]).toEqual([10, 30]);
    expect(refuel(tinyCtx, w, 'scrap')).toBeNull();
    expect(w.rig).toMatchObject({ fuel: 30, spare: 30 });
  });

  it('strips a mod in a day, with a garage or the Tool Rack, last tier first', () => {
    const w = at();
    w.rig.mods = ['engine-1', 'engine-2'];
    w.rig.backlog = { 'engine-2': 1 };
    expect(removeMod(tinyCtx, w, 'chassis-1', createRng('d'))).toBe('the rig has no such mod');
    w.rig.mods.push('nope');
    expect(removeMod(tinyCtx, w, 'nope', createRng('d'))).toBeNull();
    expect(w.log.at(-1)).toBe('The crew spends the day stripping nope off the rig.');
    expect(removeMod(tinyCtx, w, 'engine-1', createRng('d'))).toBe('remove Engine II first');
    w.position = { col: 2, row: 1 };
    expect(removeMod(tinyCtx, w, 'engine-2', createRng('d'))).toBeNull();
    expect(w.rig).toMatchObject({ mods: ['engine-1'], backlog: {} });
    expect(w.day).toBe(3);
    // Half of Engine II's 2 components come back, and of Engine I's 1, rounded up.
    expect(w.stash.components).toBe(4);
    expect(w.log).toContain(
      'The crew spends the day stripping Engine II off the rig, saving 1 special component.',
    );
    w.rig.mods = ['chassis-1', 'chassis-2', 'chassis-3'];
    expect(removeMod(tinyCtx, w, 'chassis-3', createRng('d'))).toBeNull();
    expect(w.stash.components).toBe(6);
    expect(w.log).toContain(
      'The crew spends the day stripping Chassis III off the rig, saving 2 special components.',
    );
    const bare: WastesContext = {
      ...tinyCtx,
      rules: {
        ...tinyCtx.rules,
        vehicles: {
          ...tinyCtx.rules.vehicles,
          rig: { ...tinyCtx.rules.vehicles.rig, fittings: [] },
        },
      },
    };
    const n = at([operator('a', { skills: {} })], bare);
    n.rig.mods = ['drone-hub', 'drone-hub'];
    n.rig.backlog = { 'drone-hub': 2 };
    n.position = { col: 2, row: 1 };
    expect(removeMod(bare, n, 'drone-hub', createRng('d'))).toBe(
      'it takes a garage or a Tool Rack',
    );
    n.position = { col: 1, row: 1 };
    expect(removeMod(bare, n, 'drone-hub', createRng('d'))).toBeNull();
    expect(n.rig.backlog).toEqual({ 'drone-hub': 3 });
    const inside = atSite();
    inside.rig.mods = ['engine-1'];
    inside.rig.design = { ...rigDesign(crawlCtx), fittings: ['tool-rack'] };
    enterSite(crawlCtx, inside);
    const before = structuredClone(inside);
    expect(removeMod(crawlCtx, inside, 'engine-1', createRng('d'))).toBe(
      'the crew is inside a site',
    );
    expect(inside).toEqual(before);
    n.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(removeMod(bare, n, 'drone-hub', createRng('d'))).toBe('deal with the encounter first');
    n.over = true;
    expect(removeMod(bare, n, 'drone-hub', createRng('d'))).toBe('the game is over');
  });
});

describe('keeping up the rig’s mods (CWN 2.8.3)', () => {
  it('lets each tech keep up Int + Con + 3 × Fix of the mods they could build', () => {
    const w = at();
    w.rig.mods = ['engine-1', 'chassis-1', 'drone-hub', 'reactive-defenses', 'nope'];
    // Fix-1 and no Int or Con modifier: three mods; Reactive Defenses needs Fix-2.
    expect([...keptUp(tinyCtx, w)]).toEqual(['0', '1', '2']);
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({ 'reactive-defenses': 1, nope: 1 });
    expect(w.log).toContain("No one can keep up the rig's Reactive Defenses; it stops working.");
    expect(workingMods(w)).toEqual(['engine-1', 'chassis-1', 'drone-hub']);
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({ 'reactive-defenses': 2, nope: 2 });
  });

  it('lets a Tinker keep up twice as many, and Tinker 2 a level past their Fix (1.6.1)', () => {
    const w = at([tech({ foci: [{ id: 'tinker', level: 2 }] })]);
    w.rig.mods = ['engine-1', 'chassis-1', 'drone-hub', 'reinforced-chassis', 'remote-sensors'];
    expect([...keptUp(tinyCtx, w)]).toEqual(['0', '1', '2', '3', '4']);
  });

  it('keeps the stock rig’s factory tanks working with no tech, and spares the techs for the rest', () => {
    const w = newWastesWorld(tinyCtx, [operator('a', { skills: {} })], createRng('f'));
    expect(w.rig).toMatchObject({
      mods: ['supplementary-tanks', 'extra-seating'],
      factory: ['supplementary-tanks', 'extra-seating'],
    });
    for (let i = 0; i < 8; i++) expect(camp(tinyCtx, w, createRng('c'))).toBeNull();
    expect(w.rig.backlog).toEqual({});
    expect(brokenDown(w)).toBe(false);
    expect(workingMods(w)).toEqual(['supplementary-tanks', 'extra-seating']);
    expect(rigTank(tinyCtx, w)).toBe(30);
    const t = newWastesWorld(tinyCtx, [tech()], createRng('f'));
    t.rig.mods.push('engine-1', 'chassis-1', 'drone-hub');
    expect([...keptUp(tinyCtx, t)]).toEqual(['0', '1', '2', '3', '4']);
  });

  it('strips a factory mod for good, losing fuel past the smaller tank; rebuilt, it needs upkeep', () => {
    const w = newWastesWorld(tinyCtx, [tech()], createRng('f'));
    w.stash.scrap = 2000;
    expect(w.rig.fuel).toBe(30);
    expect(removeMod(tinyCtx, w, 'supplementary-tanks', createRng('d'))).toBeNull();
    expect(w.rig).toMatchObject({ mods: ['extra-seating'], factory: ['extra-seating'], fuel: 10 });
    expect(buildMod(tinyCtx, w, 'supplementary-tanks', 'scrap', createRng('d'))).toBeNull();
    expect(w.rig).toMatchObject({
      mods: ['extra-seating', 'supplementary-tanks'],
      factory: ['extra-seating'],
      backlog: {},
    });
    w.crew = [operator('a', { skills: {} })];
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({ 'supplementary-tanks': 1 });
  });

  it('backlogs a built copy of a factory mod alone; the factory copy keeps working', () => {
    const w = newWastesWorld(tinyCtx, [operator('a', { skills: {} })], createRng('f'));
    w.rig.mods.push('supplementary-tanks');
    expect([...factorySlots(w)]).toEqual([0, 1]);
    expect([...keptUp(tinyCtx, w)]).toEqual(['0', '1']);
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({ 'supplementary-tanks': 1 });
    expect(workingMods(w)).toEqual(['supplementary-tanks', 'extra-seating']);
    expect(rigTank(tinyCtx, w)).toBe(30);
    // Stripping the built copy clears its backlog; the factory copy stays.
    expect(removeMod(tinyCtx, w, 'supplementary-tanks', createRng('d'))).toBeNull();
    expect(w.rig).toMatchObject({
      mods: ['supplementary-tanks', 'extra-seating'],
      factory: ['supplementary-tanks', 'extra-seating'],
      backlog: {},
    });
  });

  it('labels the factory copy of a mod, and gives only built copies days without upkeep', () => {
    const w = newWastesWorld(tinyCtx, [operator('a', { skills: {} })], createRng('f'));
    expect(modSlots(w)).toEqual([
      { id: 'supplementary-tanks', factory: true, days: null },
      { id: 'extra-seating', factory: true, days: null },
    ]);
    w.rig.mods.push('supplementary-tanks', 'drone-hub');
    upkeep(tinyCtx, w);
    upkeep(tinyCtx, w);
    expect(modSlots(w)).toEqual([
      { id: 'supplementary-tanks', factory: true, days: null },
      { id: 'extra-seating', factory: true, days: null },
      { id: 'supplementary-tanks', factory: false, days: 2 },
      { id: 'drone-hub', factory: false, days: 2 },
    ]);
    w.rig.backlog = {};
    expect(modSlots(w).map((m) => m.days)).toEqual([null, null, null, null]);
  });

  it('gives a factory mod the rig no longer carries no place', () => {
    const w = newWastesWorld(tinyCtx, [operator('a', { skills: {} })], createRng('f'));
    w.rig.factory = ['drone-hub', 'supplementary-tanks'];
    w.rig.mods = ['supplementary-tanks'];
    expect([...factorySlots(w)]).toEqual([0]);
    expect([...keptUp(tinyCtx, w)]).toEqual(['0']);
    expect(workingMods(w)).toEqual(['supplementary-tanks']);
  });

  it('keeps fuel in backlogged tanks when an unrelated mod comes off', () => {
    const w = at([operator('a', { skills: {} })]);
    w.rig.mods = ['supplementary-tanks', 'drone-hub'];
    w.rig.fuel = rigTank(tinyCtx, w);
    upkeep(tinyCtx, w);
    expect([w.rig.fuel, rigTank(tinyCtx, w), rigTank(tinyCtx, w, w.rig.mods)]).toEqual([
      30, 10, 30,
    ]);
    expect(removeMod(tinyCtx, w, 'drone-hub', createRng('d'))).toBeNull();
    expect(w.rig.fuel).toBe(30);
    expect(removeMod(tinyCtx, w, 'supplementary-tanks', createRng('d'))).toBeNull();
    expect(w.rig.fuel).toBe(10);
  });

  it('stops the rig after a week without upkeep, until the mod comes off', () => {
    const w = at([operator('a', { skills: {} })]);
    w.rig.mods = ['engine-1'];
    for (let i = 0; i < 7; i++) camp(tinyCtx, w, createRng('c'));
    expect(brokenDown(w)).toBe(true);
    expect(step(tinyCtx, w, { col: 2, row: 1 }, createRng('x'))).toBe(
      'the rig has broken down: a mod went a week without upkeep',
    );
    expect(removeMod(tinyCtx, w, 'engine-1', createRng('d'))).toBeNull();
    expect(brokenDown(w)).toBe(false);
  });
});
