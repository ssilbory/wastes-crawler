import { expect, it } from 'vitest';
import type { OperatorItem } from '../../../../src/data/schemas/cwn/index.ts';
import { equip, takeOne } from '../../../../src/game/cwn/wastes/inventory.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tinyCtx as ctx } from './helpers.ts';

function ready() {
  return newWastesWorld(
    ctx,
    [
      operator('a', {
        worn: 'street-leathers',
        inventory: [
          { kind: 'armor', id: 'street-leathers', quantity: 1 },
          { kind: 'armor', id: 'armored-clothing', quantity: 1 },
          { kind: 'armor', id: 'riot-shield', quantity: 1 },
          { kind: 'deck', id: 'scrap-deck', quantity: 1 },
        ],
      }),
      operator('b'),
    ],
    createRng('kit'),
  );
}

it('changes worn armor without losing the old outfit or touching the rest of the crew', () => {
  const w = ready();
  const [a, b] = w.crew;
  expect(equip(ctx, w, 'a', 'armor', 'armored-clothing')).toBeNull();
  expect(w.crew[0]?.worn).toBe('armored-clothing');
  expect(equip(ctx, w, 'a', 'armor', null)).toBeNull();
  expect(w.crew[0]?.worn).toBeNull();
  expect(w.crew[0]?.inventory).toEqual(a?.inventory);
  expect(w.crew[1]).toBe(b);
});

it('refuses accessories as outfits, absent gear and changes when busy', () => {
  const w = ready();
  const before = structuredClone(w.crew);
  expect(equip(ctx, w, 'none', 'armor', null)).toBe('no such operator');
  expect(equip(ctx, w, 'a', 'armor', 'riot-shield')).toContain('outfit');
  expect(equip(ctx, w, 'a', 'armor', 'missing')).toContain('outfit');
  expect(equip(ctx, w, 'a', 'armor', 'reinforced-clothing')).toContain('carry');
  expect(equip(ctx, w, 'a', 'deck', 'missing')).toContain('carry');
  w.over = true;
  expect(equip(ctx, w, 'a', 'deck', 'scrap-deck')).toBe('the game is over');
  expect(w.crew).toEqual(before);
});

it('uses the same deck selection as the hacking panel', () => {
  const w = ready();
  expect(equip(ctx, w, 'a', 'deck', 'scrap-deck')).toBeNull();
  expect(w.crew[0]?.deck).toBe('scrap-deck');
  expect(equip(ctx, w, 'a', 'deck', null)).toBeNull();
  expect(w.crew[0]?.deck).toBeNull();
});

it('wears a modded suit by its serial, apart from plain ones of the same armor', () => {
  const w = ready();
  const modded = {
    kind: 'armor' as const,
    id: 'street-leathers',
    quantity: 1,
    serial: 's1',
    mods: [{ id: 'customized' }],
  };
  nth(w.crew, 0).inventory.push(modded);
  expect(equip(ctx, w, 'a', 'armor', 'street-leathers', 's2')).toContain('carry');
  expect(equip(ctx, w, 'a', 'armor', 'street-leathers', 's1')).toBeNull();
  expect(nth(w.crew, 0)).toMatchObject({ worn: 'street-leathers', wornSerial: 's1' });
  expect(equip(ctx, w, 'a', 'armor', 'street-leathers')).toBeNull();
  expect(nth(w.crew, 0).wornSerial).toBeUndefined();
  expect(equip(ctx, w, 'a', 'armor', 'street-leathers', 's1')).toBeNull();
  // Handing on the plain suit leaves the modded one on; handing on that takes it off.
  const plain = nth(w.crew, 0).inventory[0] as OperatorItem;
  w.crew[0] = takeOne(nth(w.crew, 0), plain);
  expect(nth(w.crew, 0)).toMatchObject({ worn: 'street-leathers', wornSerial: 's1' });
  w.crew[0] = takeOne(nth(w.crew, 0), nth(w.crew, 0).inventory.at(-1) as OperatorItem);
  expect(nth(w.crew, 0).worn).toBeNull();
  expect(nth(w.crew, 0).wornSerial).toBeUndefined();
});
