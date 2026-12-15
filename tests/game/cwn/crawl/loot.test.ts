import { expect, it } from 'vitest';
import { takeLoot } from '../../../../src/game/cwn/crawl/act.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tinyCtx } from '../wastes/helpers.ts';

it('adds found gear to a plain stack, never to a modded unit', () => {
  const modded = {
    kind: 'weapon' as const,
    id: 'rifle',
    quantity: 1,
    serial: 's1',
    mods: [{ id: 'customized' }],
  };
  const w = newWastesWorld(tinyCtx, [operator('a', { inventory: [modded] })], createRng('l'));
  const loot = {
    bullets: null,
    scrap: null,
    components: null,
    fuel: null,
    items: [{ kind: 'weapon' as const, id: 'rifle', odds: 1 }],
    implants: [],
  };
  takeLoot(tinyCtx, w, createRng('l'), loot);
  expect(nth(w.crew, 0).inventory).toEqual([modded, { kind: 'weapon', id: 'rifle', quantity: 1 }]);
  takeLoot(tinyCtx, w, createRng('l'), loot);
  expect(nth(w.crew, 0).inventory).toEqual([modded, { kind: 'weapon', id: 'rifle', quantity: 2 }]);
});
