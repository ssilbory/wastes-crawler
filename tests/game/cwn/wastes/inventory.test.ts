import { expect, it } from 'vitest';
import { equip } from '../../../../src/game/cwn/wastes/inventory.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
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
