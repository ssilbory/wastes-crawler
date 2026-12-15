import { describe, expect, it } from 'vitest';
import type { CampPlan, Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  confirmPlan,
  sanitizePlan,
  suggestCampPlan,
} from '../../../../src/game/cwn/wastes/camp-plan.ts';
import { stripGearMod } from '../../../../src/game/cwn/wastes/gear-build.ts';
import { loseOperator } from '../../../../src/game/cwn/wastes/losses.ts';
import { sell } from '../../../../src/game/cwn/wastes/market.ts';
import {
  cancelProject,
  openProjects,
  startProject,
} from '../../../../src/game/cwn/wastes/mod-projects.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { transfer } from '../../../../src/game/cwn/wastes/transfers.ts';
import type { Payment } from '../../../../src/game/cwn/wastes/money.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { gearOf, inTown, shop, tech, tinker } from './mod-helpers.ts';
import { townCtx } from './town.ts';

const rng = () => createRng('camp');
type World = ReturnType<typeof shop>;
const start = (w: World, id = 'customized', owner = 'a', n = 1, pay: Payment = 'scrap') =>
  startProject(townCtx, w, gearOf(w, owner, 'weapon', n).place, id, pay);
const night = (w: World, plan: CampPlan) => spendNight(townCtx, w, rng(), plan);
const left = (w: World) => w.modProjects.map((p) => p.left);
const untrained = (id: string) => tech(id, null);
const mods = (w: World, owner = 'a') =>
  w.crew.find((o) => o.id === owner)?.inventory.flatMap((i) => i.mods ?? []);

describe('building a weapon or armor mod at camp (Sam’s calls; CWN 2.8.2)', () => {
  it('is paid for at the start, at a Tinker’s price, and the rifle stays in use', () => {
    const w = shop([tech('a', 1, { foci: [tinker(1)] })]);
    expect(start(w)).toBeNull();
    expect(w.stash.scrap).toBe(100_000 - 50);
    expect(w.modProjects).toEqual([{ serial: 'rifle-1', mod: 'customized', left: 28, paid: 0 }]);
    expect(w.log.at(-1)).toBe("The crew lays out Customized for a's Rifle: 28 nights' work, $500.");
    expect(start(w)).toBe('it’s already being worked on');
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
  });

  it('takes a quarter of a build day a night, and goes on after the last', () => {
    const w = shop([tech('a', 1)]);
    start(w);
    for (let i = 0; i < 27; i++) expect(night(w, { a: 'mod' })).toBeNull();
    expect(left(w)).toEqual([1]);
    expect(w.log).toContain("a works on Customized for a's Rifle: 1 night to go.");
    expect(mods(w)).toEqual([]);
    night(w, { a: 'mod' });
    expect(w).toMatchObject({ day: 29, modProjects: [], modWork: {} });
    expect(mods(w)).toEqual([{ id: 'customized', seq: 1, paid: 0 }]);
    expect(w.log).toContain("a finishes Customized for a's Rifle.");
  });

  it('goes twice as fast with one helper of Fix-0, and no faster with more', () => {
    const w = shop([tech('a', 1), tech('b', 0), tech('c', 0), untrained('d')]);
    start(w);
    night(w, { a: 'mod', d: 'mod' });
    expect(left(w)).toEqual([27]);
    night(w, { a: 'mod', b: 'mod', c: 'mod' });
    expect(left(w)).toEqual([25]);
    expect(w.log).toContain("a and b and c work on Customized for a's Rifle: 25 nights to go.");
    // Helpers alone get nowhere, and neither do people with no Fix.
    night(w, { b: 'mod' });
    night(w, { d: 'mod' });
    expect(left(w)).toEqual([25]);
    expect(w.log).toContain("b can’t get on with Customized for a's Rifle: it needs Fix-1.");
  });

  it('works on each operator’s pick, else the first they could build', () => {
    const w = shop([tech('a', 1), tech('b', 2)]);
    expect(start(w)).toBeNull();
    expect(
      startProject(townCtx, w, gearOf(w, 'b', 'armor').place, 'absorption-pads', 'scrap'),
    ).toBeNull();
    expect(left(w)).toEqual([28, 56]);
    confirmPlan(townCtx, w, { a: 'mod', b: 'mod' }, { b: 'street-leathers-1' });
    night(w, w.campPlan as CampPlan);
    expect(left(w)).toEqual([27, 55]);
    night(w, { b: 'mod' });
    expect(left(w)).toEqual([27, 54]);
    confirmPlan(townCtx, w, { a: 'mod', b: 'mod' });
    expect(w.modWork).toEqual({ b: 'street-leathers-1' });
  });

  it('gets nothing done on an ambush night, or without a working Tool Rack', () => {
    const w = shop([tech('a', 1)]);
    start(w);
    w.position = { col: 2, row: 0 };
    spendNight(townCtx, w, scriptedThen([1, 1], rng()), { a: 'mod' });
    expect([left(w), w.encounter === null]).toEqual([[28], false]);
    expect(start(w)).toBe('deal with the encounter first');
    expect(cancelProject(townCtx, w, 'rifle-1')).toBe('deal with the encounter first');
    w.encounter = null;
    w.position = { col: 1, row: 1 };
    w.rig.hp = 0;
    night(w, { a: 'mod' });
    expect(left(w)).toEqual([28]);
    expect(w.log).toContain('No mod work tonight: it takes a working Tool Rack on the rig.');
  });

  it('says what stands in the way of starting one', () => {
    const w = shop([tech('a', 1)]);
    expect(start(w, 'nope')).toBe('no such mod');
    expect(start(w, 'customized', 'a', 0, 'bullets')).toMatch(/bullets, and the rig holds/);
    expect(startProject(townCtx, w, { kind: 'weapon', owner: 'a', at: 9 }, 'x', 'scrap')).toBe(
      'no such mod',
    );
    expect(startProject(townCtx, w, { kind: 'drone', owner: 'a', at: 0 }, 'x', 'scrap')).toBe(
      'only weapons and armor are worked on at camp',
    );
    w.position = { col: 2, row: 0 };
    expect(start(w, 'customized', 'a', 1, 'credits')).toBe('credits are no good out here');
    w.rig.hp = 0;
    expect(start(w)).toBe('it takes a working Tool Rack on the rig');
    w.rig.hp = 10;
    w.crew = [tech('a', 0)];
    expect(start(w)).toBe('needs a tech with Fix-1');
    expect(w.modProjects).toEqual([]);
  });
});

describe('when a project’s gear or tech goes', () => {
  it('gives back half the components when called off, and the suit as it was', () => {
    const w = shop([tech('a', 3)]);
    const { place } = gearOf(w, 'a', 'armor');
    expect(startProject(townCtx, w, place, 'active-response', 'scrap')).toBeNull();
    expect(w.stash.components).toBe(3);
    expect(w.crew[0]?.wornSerial).toBe('street-leathers-1');
    confirmPlan(townCtx, w, { a: 'mod' }, { a: 'street-leathers-1' });
    expect(cancelProject(townCtx, w, 'nope')).toBe('no such project');
    expect(cancelProject(townCtx, w, 'street-leathers-1')).toBeNull();
    expect(w).toMatchObject({ modProjects: [], modWork: {}, stash: { components: 4 } });
    expect(w.crew[0]).toEqual(tech('a', 3));
    expect(w.log.at(-1)).toBe(
      "The crew calls off Active Response on a's Street Leathers, saving 1 special component.",
    );
    // The plan kept for the road sleeps once there's nothing to build.
    expect(sanitizePlan(townCtx, w, { a: 'mod' })).toEqual({ a: 'sleep' });
  });

  it('can’t be sold or stripped meanwhile, but goes on in another’s hands', () => {
    const w = inTown([tech('a', 1), untrained('b')]);
    start(w);
    expect(sell(townCtx, w, 'a', 'weapon', 'rifle', 'scrap', 'rifle-1')).toBe(
      'call off the mod work on it first',
    );
    const item = { kind: 'weapon' as const, id: 'rifle', serial: 'rifle-1' };
    expect(transfer(townCtx, w, rng(), 'a', 'b', item)).toBeNull();
    night(w, { a: 'mod' });
    expect(w.modProjects).toMatchObject([{ left: 27 }]);
    const { place } = gearOf(w, 'b', 'weapon', 2);
    w.crew = w.crew.map((o) => ({
      ...o,
      inventory: o.inventory.map((i) => (i.serial ? { ...i, mods: [{ id: 'autotargeting' }] } : i)),
    }));
    expect(stripGearMod(townCtx, w, place, 'autotargeting', rng())).toBe(
      'it’s being worked on: call that off',
    );
  });

  it('waits for another tech when its builder dies, and goes with its owner', () => {
    const w = shop([tech('a', 1), tech('b', 1), tech('c', 1)]);
    start(w, 'customized', 'b');
    confirmPlan(townCtx, w, { a: 'mod', c: 'mod' }, { a: 'rifle-1', c: 'rifle-1' });
    w.cyberdocMods = ['a', 'c'];
    loseOperator(w, 'a');
    expect(left(w)).toEqual([28]);
    expect([w.modWork, w.cyberdocMods]).toEqual([{ c: 'rifle-1' }, ['c']]);
    night(w, { c: 'mod' });
    expect(left(w)).toEqual([27]);
    loseOperator(w, 'b');
    expect([w.modProjects, w.modWork]).toEqual([[], {}]);
  });

  it('leaves no pick behind to put someone on the next project with its serial', () => {
    const w = shop([tech('a', 1), tech('b', 1), tech('c', 1)]);
    start(w, 'customized', 'b');
    start(w, 'customized', 'a');
    const [first, second] = w.modProjects.map((p) => p.serial);
    const picks = { a: first as string, c: second as string };
    confirmPlan(townCtx, w, { a: 'mod', c: 'mod' }, picks);
    expect(w.modWork).toEqual(picks);
    expect(cancelProject(townCtx, w, second as string)).toBeNull();
    expect(w.modWork).toEqual({ a: first });
    // The camp panel's picks, made before the project was called off.
    confirmPlan(townCtx, w, { a: 'mod', c: 'mod' }, picks);
    expect(w.modWork).toEqual({ a: first });
    w.modProjects = w.modProjects.map((p) => ({ ...p, left: 1 }));
    night(w, { a: 'mod' });
    expect([w.modProjects, w.modWork]).toEqual([[], {}]);
  });

  it('leaves out a project for a mod the data no longer has', () => {
    const w = shop([tech('a', 1)]);
    start(w);
    w.modProjects = [
      { serial: 'rifle-1', mod: 'gone', left: 3, paid: 0 },
      { serial: 'lost', mod: 'customized', left: 3, paid: 0 },
    ];
    expect(openProjects(townCtx, w)).toEqual([]);
    expect(night(w, { a: 'mod' })).toBeNull();
    expect(left(w)).toEqual([3, 3]);
  });
});

describe('the suggested plan', () => {
  it('puts a tech who could build it on each mod under way, after the watch', () => {
    const watcher: Operator = tech('w', 0, { skills: { notice: 4 } });
    const w = shop([watcher, tech('a', 1), tech('b', 1), tech('c', 0)]);
    start(w);
    expect(suggestCampPlan(townCtx, w)).toEqual({
      w: 'watch',
      a: 'mod',
      b: 'scavenge',
      c: 'sleep',
    });
    w.rig.fuel = 0;
    const noRack = { ...townCtx, rules: structuredClone(townCtx.rules) };
    noRack.rules.vehicles.rig.fittings = [];
    expect(suggestCampPlan(noRack, w)).toMatchObject({ a: 'scavenge' });
  });
});
