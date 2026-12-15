import { expect, it } from 'vitest';
import { loadPrograms, useDeck } from '../../../../src/game/cwn/hacking.ts';
import { dropProgram } from '../../../../src/game/cwn/wastes/codesmith.ts';
import { stockHere, buy, sell } from '../../../../src/game/cwn/wastes/market.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { moveCode, placeOf, stickSlots } from '../../../../src/game/cwn/wastes/storage.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { nth } from '../combat/helpers.ts';
import { hacker, inside, netCtx, s } from '../net/helpers.ts';
import { townCtx } from './town.ts';

const ctx = netCtx();
const stick = { kind: 'gear' as const, id: 'memory-stick', quantity: 1 };
const deck = { kind: 'deck' as const, id: 'scrap-deck', quantity: 1 };
const full = () =>
  hacker({ deck: deck.id, inventory: [stick, deck], loaded: hacker().loaded.slice(0, 8) });

it('keeps the rig library free, saves the stick separately and adds no stick on loading', () => {
  const w = newWastesWorld(townCtx, [full()], s());
  const old = JSON.parse(wastesWorldText(w));
  delete old.crew[0].onStick;
  old.crew[0].inventory = [deck];
  old.crew[0].edges = ['hacker', 'wired'];
  expect(parseWastesWorld(JSON.stringify(old))?.crew[0]).toMatchObject({
    inventory: [deck],
    onStick: [],
  });
  expect(moveCode(ctx, w, s(), 'h', 'stun', 'stick')).toBeNull();
  expect(moveCode(ctx, w, s(), 'h', 'stun', 'deck')).toBeNull();
  expect(moveCode(ctx, w, s(), 'h', 'door', 'stick')).toBeNull();
  expect(parseWastesWorld(wastesWorldText(w))?.crew[0]?.onStick).toEqual(['door']);
  expect(moveCode(ctx, w, s(), 'h', 'door', 'rig')).toBeNull();
  expect(nth(w.crew, 0).onStick).toEqual([]);
  expect(moveCode(ctx, w, s(), 'h', 'door', 'stick')).toBeNull();
  expect(dropProgram(w, 'h', 'door')).toBeNull();
  expect(nth(w.crew, 0).onStick).toEqual([]);
  expect(w.steps).toBe(0);
});

it('offloads instantly, counts paydata, and spends mission time only on a successful reload', () => {
  const w = inside(ctx, [full()]);
  const move = (id: string, where: 'deck' | 'stick' | 'rig') =>
    moveCode(ctx, w, s(), 'h', id, where);
  expect(move('nope', 'stick')).toContain('No such');
  expect(move('door', 'stick')).toContain('back at the rig');
  expect(move('stun', 'deck')).toContain('Already');
  expect(move('stun', 'rig')).toContain('Return');
  expect(move('door', 'deck')).toContain('back at the rig');
  expect(move('stun', 'stick')).toBeNull();
  expect(move('stun', 'stick')).toContain('Already');
  expect(move('stun', 'rig')).toContain('Return');
  w.stash.paydata.push({ holder: 'h', site: 'test-site', value: 500 });
  expect(move('stun', 'deck')).toContain('paydata');
  expect(nth(w.crew, 0).onStick).toEqual(['stun']);
  expect(move('unlock', 'stick')).toBeNull();
  expect(move('lock', 'stick')).toBeNull();
  expect(move('hijack', 'stick')).toContain('No free');
  expect(w.crawl?.minutes).toBe(0);
  expect(move('stun', 'deck')).toBeNull();
  expect(w.crawl?.minutes).toBe(15);
  const o = nth(w.crew, 0);
  expect(o.onStick).toEqual(['unlock', 'lock']);
  expect(o.loaded).toContain('stun');
  expect(useDeck(ctx.data, o, deck.id, 4)).toMatchObject({
    operator: { loaded: o.loaded.slice(0, 4) },
  });
  expect(loadPrograms(ctx.data, o, [...o.loaded, 'unlock'], 1)).toMatchObject({
    operator: { onStick: ['lock'] },
  });
});

it('sells sticks with markup, stacks them and keeps occupied slots safe', () => {
  const w = newWastesWorld(townCtx, [full()], s());
  w.stash.scrap = 1000;
  w.position = { col: 3, row: 1 };
  expect(stockHere(townCtx, w)).toContainEqual({
    kind: 'gear',
    id: stick.id,
    name: 'Memory Stick',
    price: 75,
  });
  expect(buy(townCtx, w, 'gear', stick.id, 'h', 'scrap')).toBeNull();
  expect(stickSlots(nth(w.crew, 0))).toBe(6);
  expect(moveCode(townCtx, w, s(), 'h', 'stun', 'stick')).toBeNull();
  expect(sell(townCtx, w, 'h', 'gear', stick.id, 'scrap')).toBeNull();
  expect(sell(townCtx, w, 'h', 'gear', stick.id, 'scrap')).toContain('Empty');
  expect(stickSlots(nth(w.crew, 0))).toBe(3);
});

it('clears stale deck assignments without losing programs and lets old saves unload excess code', () => {
  const w = newWastesWorld(townCtx, [full()], s());
  const o = nth(w.crew, 0);
  expect(useDeck(ctx.data, o, deck.id, 9)).toMatchObject({ ok: false });
  expect(loadPrograms(ctx.data, o, o.loaded.slice(1), 2)).toMatchObject({ ok: true });
  expect(loadPrograms(ctx.data, o, ['door', ...o.loaded.slice(2)], 2)).toMatchObject({ ok: false });
  w.position = { col: 3, row: 1 };
  expect(sell(townCtx, w, 'h', 'deck', deck.id, 'scrap')).toBeNull();
  expect(w.crew[0]).toMatchObject({ deck: null, loaded: [], programs: o.programs });
  w.crew[0] = { ...o, inventory: [stick] };
  expect(parseWastesWorld(wastesWorldText(w))?.crew[0]).toMatchObject({
    deck: null,
    loaded: [],
    programs: o.programs,
  });
});

it('loads from the rig library and unloads back to it at the rig without a stick', () => {
  const w = newWastesWorld(townCtx, [{ ...full(), inventory: [deck] }], s());
  const move = (id: string, where: 'deck' | 'stick' | 'rig') =>
    moveCode(ctx, w, s(), 'h', id, where);
  const loaded = nth(w.crew, 0).loaded;
  expect(move('door', 'rig')).toContain('Already in the rig');
  expect(move('door', 'deck')).toContain('holds 8');
  expect(move('stun', 'stick')).toContain('No free');
  expect(move('stun', 'rig')).toBeNull();
  expect(placeOf(ctx, nth(w.crew, 0), 'stun')).toBe('rig');
  w.stash.paydata.push({ holder: 'h', site: 'test-site', value: 500 });
  expect(move('door', 'deck')).toContain('paydata');
  w.stash.paydata = [];
  expect(move('door', 'deck')).toBeNull();
  expect(placeOf(ctx, nth(w.crew, 0), 'door')).toBe('deck');
  expect(nth(w.crew, 0)).toMatchObject({
    loaded: [...loaded.filter((p) => p !== 'stun'), 'door'],
    onStick: [],
  });
  expect(w.steps).toBe(0);
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  expect(move('stun', 'deck')).toContain('encounter');
  w.encounter = null;
  w.crew[0] = { ...nth(w.crew, 0), deck: null, loaded: [] };
  expect(move('stun', 'deck')).toContain('no deck in use');
});

it('drops programs only at the rig, between encounters', () => {
  const w = inside(ctx, [full()]);
  const before = structuredClone(w.crew);
  expect(dropProgram(w, 'h', 'stun')).toBe('Return to the rig first.');
  w.over = true;
  expect(dropProgram(w, 'h', 'stun')).toBe('The game is over.');
  expect(w.crew).toEqual(before);
});
