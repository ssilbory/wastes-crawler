import { expect, it } from 'vitest';
import { loadStarterCrew } from '../../../src/data/cwn.ts';
import { OperatorSchema } from '../../../src/data/schemas/cwn/operator.ts';
import { recruitStarterCrew } from '../../../src/game/cwn/starter-crew.ts';
import { route, viewOf } from '../../../src/game/cwn/wastes/map.ts';
import { ritualSummon } from '../../../src/game/cwn/wastes/spirits.ts';
import { camp, DAY_SPENT, step } from '../../../src/game/cwn/wastes/travel.ts';
import { keptUp } from '../../../src/game/cwn/wastes/upkeep.ts';
import { newWastesWorld, rigTank } from '../../../src/game/cwn/wastes/world.ts';
import type { WastesWorld } from '../../../src/data/schemas/cwn/index.ts';
import { hexKey, type Hex } from '../../../src/rules/hex.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { ctx, operator } from './wastes/helpers.ts';

const recruit = (roster: ReturnType<typeof operator>[] = [], magic = false) =>
  recruitStarterCrew(ctx.data, ctx.rules, loadStarterCrew(), roster, magic);

it('builds four legal operators with distinct roles and enough ammunition for the stock rig', () => {
  const { roster, crew } = recruit();
  expect(crew).toEqual(roster.map((o) => o.id));
  expect(roster.map((o) => o.skills)).toMatchObject([
    { shoot: 1, notice: 0 },
    { drive: 1, fix: 1 },
    { heal: 1 },
    { program: 1, fix: 1 },
  ]);
  expect(roster.every((o) => !o.magic && o.hp === o.maxHp)).toBe(true);
  expect(newWastesWorld(ctx, roster, createRng('starters')).stash.bullets).toBe(150);
});

/** Drives there and back by travel's step(), camping when a day is spent; the first refusal. */
function roundTrip(w: WastesWorld, to: Hex): string | null {
  const view = viewOf(ctx.content, w.map);
  const home = w.position;
  const rng = createRng('drive');
  const legs = [
    route(view, home, to, ctx.content.travel),
    route(view, to, home, ctx.content.travel),
  ];
  for (const h of legs.flatMap((leg) => leg as Hex[])) {
    // A scout's word of a quiet hex, given afresh each day: no encounter stops the drive.
    const drive = () => {
      w.scouted[hexKey(h)] = -1;
      return step(ctx, w, h, rng);
    };
    let why = drive();
    if (why === DAY_SPENT) why = camp(ctx, w, rng) ?? drive();
    if (why) return why;
  }
  return null;
}

it('keeps the stock rig’s Supplementary Tanks up and drives to the Transit Hub and back', () => {
  const { roster } = recruit();
  const w = newWastesWorld(ctx, roster, createRng('round-trip'));
  expect(w.rig).toMatchObject({ mods: ['supplementary-tanks'], backlog: {}, fuel: 30, spare: 30 });
  expect(rigTank(ctx, w)).toBe(30);
  // Ives (Fix-1, Drive-1) keeps the mod up (CWN 2.8.3, 3.9.4).
  expect(keptUp(ctx, w)).toEqual(new Set(['0']));
  const view = viewOf(ctx.content, w.map);
  const hub = view.map.sites.find((x) => x.id === 'transit-hub-site') as Hex;
  const home = w.position;
  const bare = structuredClone(w);
  expect(roundTrip(w, hub)).toBeNull();
  expect(w.position).toEqual(home);
  expect(w.rig.backlog).toEqual({});
  expect(w.rig.fuel + w.rig.spare).toBeCloseTo(60 - 48.75);
  // Without the tanks the same trip runs dry.
  Object.assign(bare.rig, { mods: [], factory: [] });
  bare.rig.fuel = rigTank(ctx, bare);
  expect(bare.rig.fuel).toBe(10);
  expect(roundTrip(bare, hub)).toBe('not enough fuel');
});

it('keeps each starter role in the data and off the operator', () => {
  expect(loadStarterCrew().map((s) => s.role)).toEqual([
    'rifle specialist',
    'driver',
    'medic',
    'hacker',
    'mage and summoner',
  ]);
  const { roster } = recruit();
  for (const o of roster) {
    expect(o).not.toHaveProperty('role');
    expect(OperatorSchema.parse(o)).toStrictEqual(o);
  }
});

it('recruits a fifth operator who can cast and summon in a campaign with magic on', () => {
  const { roster, crew } = recruit([], true);
  expect(crew).toHaveLength(5);
  expect(roster[4]).toMatchObject({
    id: 'starter-sera',
    magic: true,
    edges: ['spellcaster', 'summoner'],
    skills: { cast: 0, summon: 0 },
    spells: ['blast', 'heal-injury', 'bless', 'triage'],
    prepared: ['blast'],
    designs: [{ id: 'soot-hound', form: 'physical-form-i', powers: ['violent-will'] }],
  });
  const world = newWastesWorld(ctx, roster, createRng('magic-starters'), true, 'magic');
  expect(ritualSummon(ctx, world, 'starter-sera', 'soot-hound')).toBeNull();
  expect(world.spirits).toMatchObject([{ summoner: 'starter-sera', called: true }]);
  expect(recruit(roster, true)).toEqual({ roster, crew });
  expect(recruit(roster)).toEqual({ roster, crew: crew.slice(0, 4) });
});

it('reuses starters without overwriting an existing roster entry', () => {
  const original = operator('starter-mara');
  const added = recruit([original]);
  expect(added.roster[0]).toBe(original);
  expect(added.crew[0]).toBe('starter-mara-2');
  expect(recruit(added.roster)).toEqual(added);
});

it('reports invalid starter builds through character creation validation', () => {
  const starters = loadStarterCrew().map((starter) => ({
    ...starter,
    freeSkill: 'unknown-skill',
  }));
  expect(() => recruitStarterCrew(ctx.data, ctx.rules, starters, [])).toThrow('Starter Mara Vale');
});

it('rejects a starter with an invalid spirit design', () => {
  const starters = loadStarterCrew().map((s) =>
    s.spirit ? { ...s, spirit: { ...s.spirit, form: 'unknown-form' } } : s,
  );
  expect(() => recruitStarterCrew(ctx.data, ctx.rules, starters, [], true)).toThrow(
    'Starter Sera Voss',
  );
});
