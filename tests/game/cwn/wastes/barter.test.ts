import { expect, it } from 'vitest';
import type { WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import { barterFuel, barterLeft, barterScrap } from '../../../../src/game/cwn/wastes/barter.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { parseWastesWorld } from '../../../../src/game/cwn/wastes/save.ts';
import { servicesOf } from '../../../../src/render/wastes-info.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

const trade = { weapons: 1, armor: 1, gear: 1, decks: 0, deckMaxCost: 0, restrictedOdds: 0 };

/** The tiny map's gate as a trade post, with or without a pump, at a markup. */
function post(markup = 0, fuel = false): WastesContext {
  const map = nth(tiny.maps, 0);
  const gate = nth(map.sites, 0);
  const content: WastesContent = {
    ...tiny,
    maps: [
      {
        ...map,
        markup,
        sites: [{ ...gate, services: { ...gate.services, fuel, credits: false, trade } }],
      },
      nth(tiny.maps, 1),
    ],
  };
  return { ...tinyCtx, content };
}

function atPost(c = post()) {
  const w = newWastesWorld(c, [operator('a')], createRng('barter'));
  w.rig.fuel = 25;
  w.rig.spare = 20;
  w.stash.scrap = 100;
  return w;
}

it('trades scrap for fuel at double the price, tank first, up to 10 units a day', () => {
  const c = post();
  const w = atPost(c);
  expect(barterLeft(c, w)).toBe(10);
  expect(barterScrap(c, w, 4)).toBe(8);
  expect(barterFuel(c, w, 4)).toBeNull();
  expect(w.rig).toMatchObject({ fuel: 29, spare: 20 });
  expect(w.stash.scrap).toBe(92);
  expect(w.log.at(-1)).toBe('The crew trades 8 scrap for 4 fuel at The Gate.');
  expect(barterFuel(c, w, 7)).toBe('they’ll trade 6 units at most');
  expect(barterFuel(c, w, 6)).toBeNull();
  expect(w.rig).toMatchObject({ fuel: 30, spare: 25 });
  expect(w.stash.scrap).toBe(80);
  expect(barterLeft(c, w)).toBe(0);
  expect(barterFuel(c, w, 1)).toBe('they won’t trade more fuel today');
  w.day += 1;
  expect(barterLeft(c, w)).toBe(5);
});

it('prices at the map’s markup, rounding the scrap up', () => {
  const c = post(50);
  const w = atPost(c);
  expect(barterScrap(c, w, 3)).toBe(9);
  expect(barterScrap(c, w, 0.5)).toBe(2);
});

it('pays in scrap only, and only when the crew has it', () => {
  const c = post();
  const w = atPost(c);
  w.stash.scrap = 3;
  w.stash.bullets = 1000;
  expect(barterFuel(c, w, 2)).toBe("that's 4 scrap, and the rig holds 3");
  expect(w.rig).toMatchObject({ fuel: 25, spare: 20 });
});

it('stops when the rig is full, for bad amounts, and when busy', () => {
  const c = post();
  const w = atPost(c);
  expect(barterFuel(c, w, 0)).toBe('enter a positive amount of fuel');
  expect(barterFuel(c, w, Number.NaN)).toBe('enter a positive amount of fuel');
  w.rig.fuel = 30;
  w.rig.spare = 30;
  expect(barterLeft(c, w)).toBe(0);
  expect(barterFuel(c, w, 1)).toBe('the tank and the jerrycans are full');
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  expect(barterFuel(c, w, 1)).toBe('deal with the encounter first');
});

it('barters at every trade post, pump or not, and nowhere else', () => {
  const w = atPost();
  expect(barterLeft(post(0, true), w)).toBe(10);
  expect(barterFuel(post(0, true), w, 1)).toBeNull();
  expect(barterLeft(tinyCtx, w)).toBeNull();
  expect(barterFuel(tinyCtx, w, 1)).toBe('no one here trades fuel');
  w.position = { col: 2, row: 1 };
  expect(barterLeft(post(), w)).toBeNull();
  const site = nth(nth(post().content.maps, 0).sites, 0);
  expect(servicesOf(site)).toEqual(['Trade post', 'Fuel bartered for scrap', 'Garage']);
});

it('loads a save from before bartering with nothing traded', () => {
  const w = atPost();
  const old: Partial<typeof w> = { ...w };
  delete old.bartered;
  expect(parseWastesWorld(JSON.stringify(old))?.bartered).toBeNull();
});

it('keeps each post’s daily limit as the rig drives between posts', () => {
  const base = post();
  const map = nth(base.content.maps, 0);
  const gate = nth(map.sites, 0);
  const other = { ...gate, id: 'other-post', name: 'The Other Post', col: 2, row: 1 };
  const c: WastesContext = {
    ...base,
    content: {
      ...base.content,
      maps: [{ ...map, sites: [gate, other] }, nth(base.content.maps, 1)],
    },
  };
  const w = atPost(c);
  w.rig.spare = 0;
  expect(barterFuel(c, w, 6)).toBeNull();
  w.position = { col: 2, row: 1 };
  expect(barterLeft(c, w)).toBe(10);
  expect(barterFuel(c, w, 4)).toBeNull();
  w.position = { col: 1, row: 1 };
  expect(barterLeft(c, w)).toBe(4);
  expect(w.bartered).toEqual({ day: 1, units: { gate: 6, 'other-post': 4 } });
  w.day += 1;
  expect(barterLeft(c, w)).toBe(10);
  expect(barterFuel(c, w, 1)).toBeNull();
  expect(w.bartered).toEqual({ day: 2, units: { gate: 1 } });
});

it('shows what is left to trade without float noise after fractional trades', () => {
  const c = post();
  const w = atPost(c);
  w.rig.fuel = 10;
  w.rig.spare = 30;
  expect(barterFuel(c, w, 1.1)).toBeNull();
  expect(barterFuel(c, w, 2.2)).toBeNull();
  expect(barterLeft(c, w)).toBe(6.7);
  expect(barterFuel(c, w, 6.8)).toBe('they’ll trade 6.7 units at most');
  w.rig.fuel = 26.25;
  expect(barterFuel(c, w, 4)).toBe('they’ll trade 3.75 units at most');
  w.rig.fuel = 26.004;
  expect(barterFuel(c, w, 4)).toBe('they’ll trade 3.99 units at most');
  expect(barterFuel(c, w, 3.99)).toBeNull();
});
