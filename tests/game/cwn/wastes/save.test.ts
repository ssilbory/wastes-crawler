import { describe, expect, it } from 'vitest';
import {
  migrateWastesWorld,
  readWastesSlot,
  wastesWorldText,
} from '../../../../src/game/cwn/wastes/save.ts';
import { vehicleLeft, type HideoutState } from '../../../../src/game/cwn/wastes/hideouts.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { raiding } from '../crawl/raid-helpers.ts';
import { ctx, operator, tinyCtx } from './helpers.ts';

const world = () => newWastesWorld(tinyCtx, [operator('a')], createRng('save'));

describe('a Chrome Wastes save slot', () => {
  it('tells an empty slot, a world, and an unreadable save apart', () => {
    const w = world();
    expect(readWastesSlot(null)).toEqual({ kind: 'empty' });
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    expect(readWastesSlot('{')).toEqual({ kind: 'unreadable' });
    expect(readWastesSlot('{}')).toEqual({ kind: 'unreadable' });
    expect(readWastesSlot('')).toEqual({ kind: 'unreadable' });
  });

  it('loads a save from before factory mods with none, keeping its own mods', () => {
    const w = world();
    const rig: Partial<typeof w.rig> = { ...w.rig, mods: ['engine-1'] };
    delete rig.factory;
    const old = readWastesSlot(JSON.stringify({ ...w, rig }));
    expect(old).toMatchObject({
      kind: 'world',
      world: { rig: { mods: ['engine-1'], factory: [] } },
    });
  });

  it('loads a save from before mod work with none under way', () => {
    const w = world();
    const old: Partial<typeof w> = { ...w };
    delete old.modProjects;
    delete old.modWork;
    delete old.cyberdocMods;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
  });

  it('loads a save from before raider camps with no leads, raids, or stolen vehicles', () => {
    const w = world();
    const old: Partial<typeof w> = { ...w, stash: { ...w.stash } };
    delete old.leads;
    delete old.hideouts;
    delete old.searched;
    delete old.fleet;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
    const inside = world();
    inside.crawl = {
      site: 'x',
      level: 0,
      at: { x: 0, y: 0 },
      facing: 'n',
      minutes: 0,
      alerted: false,
      seen: {},
      hacker: null,
      link: null,
      fight: null,
      raid: null,
    };
    const crawl: Record<string, unknown> = { ...inside.crawl };
    delete crawl.raid;
    expect(readWastesSlot(JSON.stringify({ ...inside, crawl }))).toEqual({
      kind: 'world',
      world: inside,
    });
  });

  it('loads a camp saved before its vehicle could be wrecked, and one whose vehicle was', () => {
    const w = world();
    w.hideouts = {
      old: { taken: false, defendersLeft: 4, ran: false },
      new: { taken: false, defendersLeft: 4, ran: false, wrecked: true },
    };
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    expect(vehicleLeft(w.hideouts.old as HideoutState)).toBe(true);
    expect(vehicleLeft(w.hideouts.new as HideoutState)).toBe(false);
  });

  it('loads a raid saved with a begun-by-day flag, and a party with no vehicle field', () => {
    const w = raiding();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    const away: Record<string, unknown> = { ...w.away };
    delete away.ride;
    const old = { ...w, away, crawl: { ...crawl, raid: { ...crawl.raid, byDay: true } } };
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
  });

  it('brings a first-version save up to date with no known foes or level-ups', () => {
    const w = world();
    const old: Partial<typeof w> = { ...w, version: 1 as unknown as 7 };
    delete old.foes;
    delete old.levelUps;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
    expect(migrateWastesWorld(null)).toBeNull();
    const now = {
      version: 7,
      passengers: [],
      freedCaptive: null,
      away: null,
      stash: {},
      fleet: [],
    };
    expect(migrateWastesWorld({ version: 7 })).toEqual({ version: 7 });
    expect(migrateWastesWorld({ version: 3 })).toEqual(now);
  });

  it('keeps a sixth-version save’s stolen vehicles in the fleet, each with a uid', () => {
    const w = world();
    const car = { model: 'car', hp: 9, fuel: 0, fault: true };
    const old = { ...w, version: 6, stash: { ...w.stash, vehicles: [car, car] } };
    delete (old as Partial<typeof w>).fleet;
    const kept = {
      driver: null,
      riders: [],
      fittings: [],
      weapons: [],
      mods: [],
      backlog: {},
      factory: [],
    };
    expect(readWastesSlot(JSON.stringify(old))).toEqual({
      kind: 'world',
      world: {
        ...w,
        fleet: [
          { ...car, ...kept, uid: 'vehicle-1' },
          { ...car, ...kept, uid: 'vehicle-2' },
        ],
      },
    });
    const none: Partial<typeof w> = { ...w, version: 6 as unknown as 7 };
    delete none.fleet;
    expect(readWastesSlot(JSON.stringify(none))).toEqual({ kind: 'world', world: w });
  });

  it('loads a kept vehicle saved before fleet mods with no factory mods, payments, or free mod', () => {
    const w = world();
    const car = { uid: 'vehicle-1', model: 'car', hp: 9, fuel: 0, fault: false };
    const old = { ...w, fleet: [{ ...car, mods: ['engine-1'], backlog: { 'engine-1': 2 } }] };
    const loaded = readWastesSlot(JSON.stringify(old));
    expect(loaded).toMatchObject({ kind: 'world' });
    const [v] = (loaded as { world: typeof w }).world.fleet;
    expect(v).toEqual({
      ...car,
      driver: null,
      riders: [],
      fittings: [],
      weapons: [],
      mods: ['engine-1'],
      backlog: { 'engine-1': 2 },
      factory: [],
    });
    expect(v && 'paid' in v).toBe(false);
  });

  it('gives a fourth-version save no passengers', () => {
    const w = world();
    const old: Record<string, unknown> = { ...w, version: 4 };
    delete old.passengers;
    delete old.freedCaptive;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
  });

  it('turns a second-version contract flag, or none, into jobs taken', () => {
    const w = world();
    const before: Partial<typeof w> = { ...w };
    delete before.quests;
    const stash: Partial<typeof w.stash> = { ...w.stash };
    delete stash.cargo;
    const load = (more: object) =>
      readWastesSlot(JSON.stringify({ ...before, stash, version: 2, ...more }));
    const taken = (status: 'active' | 'done', step: number) => ({
      kind: 'world',
      world: { ...w, quests: { 'transit-records': { status, step, acceptedDay: 1 } } },
    });
    expect(load({ contract: 'active' })).toEqual(taken('active', 0));
    expect(load({ contract: 'completed' })).toEqual(taken('done', 1));
    expect(load({ contract: 'available' })).toEqual({ kind: 'world', world: w });
    expect(load({})).toEqual({ kind: 'world', world: w });
    const first: Record<string, unknown> = { ...before, version: 1, contract: 'active' };
    delete first.foes;
    expect(readWastesSlot(JSON.stringify(first))).toEqual(taken('active', 0));
  });

  it('keeps a third-version encounter on its line after the Dragon Wastes lost two', () => {
    const lines = ctx.content.maps.find((m) => m.id === 'dragon-wastes')?.encounters ?? [];
    expect(lines.map((e) => e.id)).not.toContain('dragon');
    const load = (map: string, entry: number | null, scouted = {}) => {
      const encounter = entry === null ? null : { entry, count: 1, hostile: true, scouted: false };
      const slot = readWastesSlot(
        JSON.stringify({ ...world(), map, encounter, scouted, version: 3 }),
      );
      if (slot.kind !== 'world') throw new Error(slot.kind);
      return slot.world;
    };
    const met = (entry: number) => load('dragon-wastes', entry).encounter?.entry;
    expect(nth(lines, met(0) as number).id).toBe('orc-veteran');
    expect(nth(lines, met(4) as number).id).toBe('drake');
    expect(nth(lines, met(15) as number).id).toBe('wheel-caller');
    // The warboss and the dragon are gone from the road.
    expect([met(1), met(5)]).toEqual([undefined, undefined]);
    expect(load('dragon-wastes', null).encounter).toBeNull();
    expect(load('dragon-wastes', null, { '1,1': -1, '1,2': 5, '1,3': 6 }).scouted).toEqual({
      '1,1': -1,
      '1,2': -1,
      '1,3': 4,
    });
    expect(load('hollow-reach', 5).encounter?.entry).toBe(5);
  });
});
