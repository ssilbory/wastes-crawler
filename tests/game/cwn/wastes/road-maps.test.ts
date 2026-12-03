import { expect, it } from 'vitest';
import {
  buyRoadMap,
  roadMapOffer,
  roadMapPrice,
} from '../../../../src/game/cwn/wastes/road-maps.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { hexKey } from '../../../../src/rules/hex.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, operator, tinyCtx } from './helpers.ts';
import { nth } from '../combat/helpers.ts';

it('finds the next uncharted settlement and follows highway exits once local settlements are known', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('maps'));
  const first = roadMapOffer(ctx, w);
  expect(first?.destination.name).toBe('Rustwater');
  expect(first?.steps).toBe(12);
  w.explored[w.map] = ['2,12', '14,12'];
  const second = roadMapOffer(ctx, w);
  expect(second?.destination.name).toBe('Sawtooth Market');
  if (second) w.explored[w.map] = [...(w.explored[w.map] ?? []), hexKey(second.destination)];
  const third = roadMapOffer(ctx, w);
  expect(third?.destination.name).toBe('Cul-de-Sac Seven');
  expect(third?.routes.map((r) => r.map)).toEqual(['city-edge', 'dead-suburbs']);

  w.position = { col: 3, row: 12 };
  expect(roadMapOffer(ctx, w)).toBeNull();
  w.position = { ...ctx.content.start };
  w.over = true;
  expect(roadMapOffer(ctx, w)).toBeNull();
});

it('reveals paid routes once, keeps explored terrain, and leaves travel state alone', () => {
  const priced = { ...ctx, content: { ...ctx.content, roadMapPrice: 40 } };
  const w = newWastesWorld(priced, [operator('a')], createRng('maps'));
  const initial = structuredClone(w);
  expect(roadMapPrice(priced, w)).toBe(40);
  expect(buyRoadMap(priced, w, 'rustwater', 'scrap')).toMatch(/4 scrap/);
  expect(w).toEqual(initial);

  w.stash.scrap = 8;
  expect(buyRoadMap(priced, w, 'rustwater', 'scrap')).toBeNull();
  expect(w.stash.scrap).toBe(4);
  expect(w.explored[w.map]).toEqual(expect.arrayContaining(['2,12', '10,12', '14,12']));
  expect(w.position).toEqual(initial.position);
  expect(w.rng).toEqual(initial.rng);
  expect(w.day).toBe(initial.day);
  expect(buyRoadMap(priced, w, 'rustwater', 'scrap')).toMatch(/unavailable/);
  expect(w.stash.scrap).toBe(4);
});

it('charts a route onto a map the crew has never seen', () => {
  const priced = { ...ctx, content: { ...ctx.content, roadMapPrice: 40 } };
  const w = newWastesWorld(priced, [operator('a')], createRng('maps'));
  w.explored[w.map] = ['2,12', '14,12', '20,4'];
  expect(w.explored['dead-suburbs']).toBeUndefined();
  w.stash.scrap = 8;
  expect(buyRoadMap(priced, w, 'cul-de-sac-seven', 'scrap')).toBeNull();
  expect(w.explored['dead-suburbs']).toContain('8,7');
});

it('passes over an exit the rig can’t reach', () => {
  const map = nth(tinyCtx.content.maps, 0);
  const other = nth(tinyCtx.content.maps, 1);
  const lake = { name: 'the lake', col: 4, row: 0, to: { map: 'other', col: 1, row: 0 } };
  const region = {
    ...tinyCtx,
    content: {
      ...tinyCtx.content,
      maps: [
        { ...map, exits: [lake, ...map.exits] },
        { ...other, sites: [{ ...nth(map.sites, 0), id: 'far', name: 'Far', col: 1, row: 0 }] },
      ],
    },
  };
  const w = newWastesWorld(region, [operator('a')], createRng('maps'));
  const offer = roadMapOffer(region, w);
  expect(offer?.destination.id).toBe('far');
  expect(offer?.routes[0]?.path.at(-1)).toMatchObject({ col: 5, row: 1 });
});

it('keeps prices configurable and blocks maps during encounters', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('maps'));
  const unpriced = structuredClone(ctx);
  delete unpriced.content.roadMapPrice;
  expect(roadMapPrice(unpriced, w)).toBeNull();
  expect(buyRoadMap(unpriced, w, 'rustwater', 'scrap')).toMatch(/unavailable/);
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  expect(buyRoadMap(ctx, w, 'rustwater', 'scrap')).toMatch(/deal with the encounter/);
});

it('does not chart a locked outpost or an impassable destination', () => {
  const outpost = {
    ...ctx.content.maps.flatMap((m) => m.sites).find((s) => s.kind === 'settlement'),
    id: 'outpost',
    name: 'Outpost',
    kind: 'settlement' as const,
  };
  const [map, other] = structuredClone(tinyCtx.content.maps);
  if (!map || !other || !outpost.services) throw new Error('missing test content');
  map.sites.push(
    { ...outpost, services: outpost.services, col: 2, row: 1, hiddenUntil: 'a-boss' },
    { ...outpost, id: 'lake', services: outpost.services, col: 4, row: 0 },
  );
  const content = { ...tinyCtx.content, maps: [map, other] };
  const region = { ...tinyCtx, content };
  const w = newWastesWorld(region, [operator('a')], createRng('maps'));
  // Remove the neighboring outpost from the starting exploration so it could be sold.
  w.explored[w.map] = ['1,1'];
  expect(roadMapOffer(region, w)).toBeNull();
  w.ladder.beaten.push('a-boss');
  expect(roadMapOffer(region, w)?.destination.id).toBe('outpost');
});
