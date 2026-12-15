import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  confirmPlan,
  planFor,
  sanitizePlan,
  suggestCampPlan,
} from '../../../../src/game/cwn/wastes/camp-plan.ts';
import { gearOffers, stripProblem } from '../../../../src/game/cwn/wastes/gear-build.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { sell } from '../../../../src/game/cwn/wastes/market.ts';
import {
  dropLostProjects,
  modTeams,
  openProjects,
  startProject,
} from '../../../../src/game/cwn/wastes/mod-projects.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { gearOf, inTown, shop, tech } from './mod-helpers.ts';
import { townCtx } from './town.ts';

type World = ReturnType<typeof shop>;
/** Customized on a's rifle (Fix-1), serial rifle-1. */
const onRifle = (w: World) =>
  startProject(townCtx, w, gearOf(w, 'a', 'weapon', 1).place, 'customized', 'scrap');
/** Absorption Pads on a's suit (Fix-2), serial street-leathers-1. */
const onSuit = (w: World) =>
  startProject(townCtx, w, gearOf(w, 'a', 'armor').place, 'absorption-pads', 'scrap');
const both = (crew: Operator[]) => {
  const w = shop(crew);
  expect([onRifle(w), onSuit(w)]).toEqual([null, null]);
  return w;
};
const left = (w: World) => w.modProjects.map((p) => p.left);
const teams = (w: World, picks = {}) =>
  Object.fromEntries(
    [...modTeams(w.crew, openProjects(townCtx, w), picks)].map(([id, p]) => [id, p.project.serial]),
  );
/** Two techs busy on mods need someone else on watch. */
const watcher = () => tech('w', null, { skills: { notice: 4 } });

describe('sharing the techs among the mods under way', () => {
  it('gives two projects a tech each, in the suggested plan and the night it plays', () => {
    const w = both([watcher(), tech('a', 2), tech('b', 2)]);
    const plan = suggestCampPlan(townCtx, w);
    expect(plan).toEqual({ w: 'watch', a: 'mod', b: 'mod' });
    const [rifle, suit] = left(w) as [number, number];
    spendNight(townCtx, w, createRng('n'), plan);
    expect(left(w)).toEqual([rifle - 1, suit - 1]);
  });

  it('leaves the later one waiting when one tech is all there is', () => {
    const w = both([watcher(), tech('a', 2)]);
    expect(suggestCampPlan(townCtx, w)).toEqual({ w: 'watch', a: 'mod' });
    expect(teams(w)).toEqual({ a: 'rifle-1' });
  });

  it('keeps the tech who can build only one of them on that one', () => {
    for (const crew of [
      [tech('a', 2), tech('b', 1)],
      [tech('b', 1), tech('a', 2)],
    ])
      expect(teams(both(crew))).toEqual({ a: 'street-leathers-1', b: 'rifle-1' });
  });

  it('keeps picks, staffs what they leave, and puts spare hands where one works alone', () => {
    const w = both([tech('a', 2), tech('b', 2), tech('c', 0), tech('d', null)]);
    expect(teams(w, { a: 'street-leathers-1' })).toEqual({
      a: 'street-leathers-1',
      b: 'rifle-1',
      c: 'rifle-1',
    });
    // With no one to build either, helpers still turn up, and say what they lack.
    w.crew = w.crew.map((o) => ({ ...o, skills: { fix: 0 } }));
    expect(new Set(Object.values(teams(w)))).toEqual(new Set(['rifle-1']));
    w.modProjects = [];
    expect(teams(w)).toEqual({});
  });
});

describe('the mod job in a confirmed plan', () => {
  const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };

  it('is saved with who works on what, and worked on at a journey’s camps', () => {
    const w = both([tech('a', 2)]);
    confirmPlan(townCtx, w, { a: 'mod' }, { a: 'street-leathers-1' });
    expect([w.campPlan, w.modWork]).toEqual([{ a: 'mod' }, { a: 'street-leathers-1' }]);
    const [rifle, suit] = left(w) as [number, number];
    w.position = { col: 1, row: 1 };
    w.steps = townCtx.content.travel.stepsPerDay;
    expect(travelTo(townCtx, w, { col: 2, row: 1 }, high)).toBeNull();
    expect(w.day).toBe(2);
    expect(left(w)).toEqual([rifle, suit - 1]);
  });

  it('becomes sleep once no project is left, or none the content knows', () => {
    const w = shop([tech('a', 1)]);
    onRifle(w);
    confirmPlan(townCtx, w, { a: 'mod' });
    expect(planFor(townCtx, w)).toEqual({ a: 'mod' });
    w.modProjects = w.modProjects.map((p) => ({ ...p, mod: 'gone' }));
    expect(sanitizePlan(townCtx, w, { a: 'mod' })).toEqual({ a: 'sleep' });
    w.modProjects = [];
    expect(planFor(townCtx, w)).toEqual({ a: 'sleep' });
  });
});

describe('a saved project whose mod or item the content no longer has', () => {
  it('ends with all its components back, and frees the item', () => {
    const w = inTown([tech('a', 1)]);
    onRifle(w);
    confirmPlan(townCtx, w, { a: 'mod' }, { a: 'rifle-1' });
    w.modProjects = w.modProjects.map((p) => ({ ...p, mod: 'gone', paid: 3 }));
    const before = w.stash.components;
    dropLostProjects(townCtx, w);
    expect(w).toMatchObject({ modProjects: [], modWork: {}, stash: { components: before + 3 } });
    expect(w.log.at(-1)).toBe(
      'Mod work that can’t be finished is called off, saving 3 special components.',
    );
    expect(w.crew[0]).toEqual(tech('a', 1));
    const rifle = gearOf(w, 'a', 'weapon', 1);
    expect(gearOffers(townCtx, w, rifle).find((o) => o.mod.id === 'customized')?.problem).toBe(
      null,
    );
    expect(sell(townCtx, w, 'a', 'weapon', 'rifle', 'scrap')).toBeNull();
  });

  it('gives nothing back for an item no one has, and leaves the rest alone', () => {
    const w = both([tech('a', 2)]);
    const kept = w.modProjects;
    w.modProjects = [...kept, { serial: 'lost', mod: 'customized', left: 3, paid: 2 }];
    const before = w.stash.components;
    dropLostProjects(townCtx, w);
    expect([w.modProjects, w.stash.components]).toEqual([kept, before]);
    dropLostProjects(townCtx, w);
    expect(w.modProjects).toEqual(kept);
  });

  it('frees a modded item too, its other mods still on it', () => {
    const w = shop([tech('a', 1)]);
    onRifle(w);
    const mods = [{ id: 'autotargeting' }];
    w.crew = w.crew.map((o) => ({
      ...o,
      inventory: o.inventory.map((i) => (i.serial ? { ...i, mods } : i)),
    }));
    const at = gearOf(w, 'a', 'weapon', 1).place;
    expect(stripProblem(townCtx, w, at, 'autotargeting')).toMatch(/being worked on/);
    w.modProjects = w.modProjects.map((p) => ({ ...p, mod: 'gone' }));
    dropLostProjects(townCtx, w);
    expect(stripProblem(townCtx, w, at, 'autotargeting')).toBeNull();
    expect(gearOf(w, 'a', 'weapon', 1).target.mods).toEqual(mods);
  });
});
