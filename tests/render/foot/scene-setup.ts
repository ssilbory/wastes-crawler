// People and cover to lay out, and the windows to do it in, for the tests of the scene.
import type { Free, Stander } from '../../../src/render/foot/foot-cells.ts';
import type { Box } from '../../../src/render/foot/foot-scene.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { nth } from '../../game/cwn/combat/helpers.ts';

export const stander = (id: string, patch: Partial<Stander> = {}): Stander => ({
  ...{ id, side: 'party', band: 'close', size: 1, top: 2 },
  ...{ out: false, pinned: false, recent: false },
  ...patch,
});
export const many = (n: number, patch: Partial<Stander> = {}, from = 'x') =>
  Array.from({ length: n }, (_, i) => stander(`${from}${i}`, patch));

/** The scene's box at each size the game is played at, with its text's size. */
export const WINDOWS: [string, number, number, number][] = [
  ['1440x900', 1420, 520, 1],
  ['1280x800', 1260, 442, 1],
  ['1024x640', 1004, 320, 1],
  ['1024x640 large', 1004, 256, 19 / 15],
  ['390x844', 374, 405, 1],
  ['320x568', 304, 185, 1],
  ['320x568 large', 304, 100, 19 / 15],
  ['844x390', 528, 298, 1],
  ['667x375', 408, 282, 1],
];
export const cross = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Someone of every sort, in no order, with one picked on each side. */
export function crowd(seed: string): Stander[] {
  const rng = createRng(seed);
  const some = <T>(xs: readonly T[]) => nth(xs, rng.int(0, xs.length - 1));
  const side = (s: 'party' | 'enemy', n: number) =>
    many(n, { side: s }, s).map((x) => ({
      ...x,
      band: some(['far', 'close', 'melee'] as const),
      out: rng.int(0, 3) === 0,
      size: some([1, 1, 1.2, 1.5]),
      top: some([2, 17, 24]),
    }));
  const all = [...side('party', rng.int(1, 9)), ...side('enemy', rng.int(1, 18))];
  for (const s of ['party', 'enemy']) {
    const first = all.find((x) => x.side === s);
    if (first) first.pinned = true;
  }
  return all;
}

/** A piece of free cover. */
export const cover = (spot: string, order: number, patch: Partial<Free> = {}): Free => ({
  ...{ spot, order, side: 'party', band: 'close', art: 'wall', heavy: true },
  ...patch,
});
