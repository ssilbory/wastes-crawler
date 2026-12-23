import { noise } from './pixel/texel.ts';

/** Salt seams cross the exposed rock between the timbers in six short runs. */
export function saltHeight(seed: number, i: number) {
  return 24 + Math.floor(noise(seed, 0, 0, 38) * 17) + Math.floor(noise(seed, i, 1, 38) * 9) - 4;
}

/** Each shelf holds two bays of five volumes, some missing their gilt tooling. */
export function volume(seed: number, shelf: number, book: number) {
  const pick = noise(seed, shelf, book, 16);
  return {
    pick,
    top: 4 + Math.floor(noise(seed, shelf, book, 17) * 7),
    gilt: noise(seed, shelf, book, 15) < 0.72,
  };
}
