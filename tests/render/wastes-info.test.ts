import { describe, expect, it } from 'vitest';
import type { WastesSite } from '../../src/data/schemas/cwn/index.ts';
import { servicesOf, wastesHexInfo } from '../../src/render/wastes-info.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { hexKey } from '../../src/rules/hex.ts';
import { createRng } from '../../src/rules/rng.ts';
import { kept, operator, tiny, tinyCtx } from '../game/cwn/wastes/helpers.ts';

// What the side panel says of a hex on the wastes map (Sam's call: hex info, phase 9b).
const fresh = () => {
  const w = newWastesWorld(tinyCtx, [operator('a')], createRng('i'));
  w.explored = { tiny: ['1,1', '2,1', '3,1', '4,0', '5,1', '5,2'].map((k) => hexKey(toHex(k))) };
  return w;
};
const toHex = (k: string) => {
  const [col, row] = k.split(',').map(Number) as [number, number];
  return { col, row };
};

describe('hex info', () => {
  it('names the rig’s hex, its site, and its services', () => {
    const w = fresh();
    expect(wastesHexInfo(tinyCtx, w, { col: 1, row: 1 })).toEqual({
      title: 'The Gate',
      lines: ['The rig is here.', 'Scrubland · Highway', 'Fuel, and credits taken', 'Garage'],
    });
  });

  it('gives the drive there: hexes, eighths, days, fuel', () => {
    const w = fresh();
    expect(wastesHexInfo(tinyCtx, w, { col: 3, row: 1 }).lines[0]).toBe(
      '2 hexes away: 2 eighths of driving (0.3 days), about 2.5 fuel.',
    );
    expect(wastesHexInfo(tinyCtx, w, { col: 2, row: 1 }).lines[0]).toMatch(/^1 hex away/);
    const target = { col: 3, row: 1 };
    const preview = [{ col: 2, row: 1 }, target];
    expect(wastesHexInfo(tinyCtx, w, target, preview)).toEqual(wastesHexInfo(tinyCtx, w, target));
  });

  it('tells a party on foot where it and the rig are, and the walk', () => {
    const w = fresh();
    expect(leaveRig(tinyCtx, w, { stay: [] })).toBeNull();
    const line = (col: number) => wastesHexInfo(tinyCtx, w, { col, row: 1 }).lines.slice(0, 2);
    expect(line(1)).toEqual(['The party is here.', 'The rig is parked here.']);
    expect(line(3)[0]).toBe('2 hexes away: 8 eighths of walking (1.0 days).');
    w.position = { col: 2, row: 1 };
    expect(line(1)).toEqual([
      '1 hex away: 4 eighths of walking (0.5 days).',
      'The rig is parked here.',
    ]);
    const foes = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    w.encounter = { ...foes, group: 'rig' };
    expect(line(3)[0]).toBe('1 hex away: 4 eighths of walking (0.5 days).');
  });

  it('counts every driven vehicle’s fuel, and a party’s own when it’s out in one', () => {
    const w = fresh();
    w.crew = [operator('a'), operator('b')];
    w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 5, fault: false }), driver: 'a' }];
    const line = () => wastesHexInfo(tinyCtx, w, { col: 3, row: 1 }).lines[0];
    expect(line()).toBe('2 hexes away: 2 eighths of driving (0.3 days), about 3.8 fuel.');
    expect(leaveRig(tinyCtx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    expect(line()).toBe('2 hexes away: 2 eighths of driving (0.3 days), about 1.3 fuel.');
  });

  it('marks impassable land, exits, danger, and what a scout saw', () => {
    const w = fresh();
    expect(wastesHexInfo(tinyCtx, w, { col: 4, row: 0 })).toEqual({
      title: 'Toxic Lake',
      lines: ['No way there from here.', 'Toxic Lake: impassable'],
    });
    w.scouted = { [hexKey({ col: 5, row: 1 })]: 0, [hexKey({ col: 5, row: 2 })]: -1 };
    const east = wastesHexInfo(tinyCtx, w, { col: 5, row: 1 }).lines;
    expect(east).toContain('Off the map: the east road');
    expect(east).toContain('Scouted: Unaffiliated Street Thug waiting');
    const rough = wastesHexInfo(tinyCtx, w, { col: 5, row: 2 }).lines;
    expect(rough[1]).toBe('Scrubland · Dangerous ground');
    expect(rough).toContain('Scouted: nothing moving');
    expect(wastesHexInfo(tinyCtx, w, { col: 3, row: 2 }).title).toBe('Unexplored');
    expect(wastesHexInfo(tinyCtx, { ...w, explored: {} }, { col: 1, row: 1 }).title).toBe(
      'Unexplored',
    );
  });

  it('keeps a site hidden until its rung falls', () => {
    const w = fresh();
    const gate = tiny.maps[0]?.sites[0] as WastesSite;
    const ctx = {
      ...tinyCtx,
      content: {
        ...tiny,
        maps: tiny.maps.map((m, i) =>
          i === 0 ? { ...m, sites: [{ ...gate, hiddenUntil: 'rung-1' }] } : m,
        ),
      },
    };
    expect(wastesHexInfo(ctx, w, { col: 1, row: 1 }).title).toBe('Scrubland');
    w.ladder.beaten = ['rung-1'];
    expect(wastesHexInfo(ctx, w, { col: 1, row: 1 }).title).toBe('The Gate');
  });

  it('lists every service a site can have', () => {
    const town = {
      id: 't',
      name: 'T',
      kind: 'settlement',
      col: 0,
      row: 0,
      services: {
        fuel: true,
        credits: false,
        workshop: null,
        trade: { weapons: 1, armor: 1, gear: 1, restrictedOdds: 0, decks: 0, deckMaxCost: 0 },
        doc: { name: 'Doc', skill: 1, tools: 0, cyberStock: 1, rentPerDay: 500 },
        codesmith: true,
      },
    } as WastesSite;
    expect(servicesOf(town)).toEqual([
      'Fuel',
      'Trade post',
      'Fuel bartered for scrap',
      'Street doc: Doc',
      'Codesmith',
    ]);
    expect(servicesOf({ ...town, kind: 'crawl' })).toEqual(['A site to go into']);
    expect(servicesOf({ ...town, services: { ...town.services, fuel: false } })[0]).toBe(
      'Trade post',
    );
  });
});
