import { describe, expect, it } from 'vitest';
import type { Panel } from '../../../src/render/dungeon-panel.ts';
import { MAT, type Mat } from '../../../src/render/pixel/palette.ts';
import * as flats from '../../../src/render/pixel/style-flats.ts';
import * as walls from '../../../src/render/pixel/style-walls.ts';
import { SITE_TEXTURES, surfaceSeed } from '../../../src/render/pixel/surfaces.ts';
import { levelOf, matOf, seedOf } from '../../../src/render/pixel/texel.ts';
import { door } from '../../../src/render/pixel/walls.ts';

type Tex = (u: number, v: number, seed: number) => number;
const SEEDS = Array.from({ length: 24 }, (_, i) => seedOf(`${i},${i * 3}:n`));
const swatch = (tex: Tex, seed: number) =>
  Array.from({ length: 64 * 64 }, (_, i) =>
    tex(((i % 64) + 0.5) / 64, ((i >> 6) + 0.5) / 64, seed),
  );
const mats = (tex: Tex) => new Set(SEEDS.flatMap((s) => swatch(tex, s).map(matOf)));

describe('styled dungeon textures (src/render/pixel/style-*.ts)', () => {
  it.each([
    ['crypt masonry', walls.cryptMasonry, [MAT.chalk, MAT.mortar]],
    ['crypt niches', walls.cryptWall, [MAT.chalk, MAT.mortar, MAT.stone]],
    ['keep masonry', walls.keepMasonry, [MAT.wood, MAT.stone, MAT.mortar]],
    ['keep posts', walls.keepWall, [MAT.wood, MAT.stone, MAT.mortar, MAT.iron]],
    ['wet bricks', walls.waterMasonry, [MAT.moss, MAT.mortar, MAT.water, MAT.stone]],
    ['culvert', walls.waterWall, [MAT.moss, MAT.mortar, MAT.water, MAT.stone, MAT.iron]],
    ['rock', walls.mineMasonry, [MAT.stone, MAT.dirt]],
    ['pit props', walls.mineWall, [MAT.stone, MAT.dirt, MAT.wood, MAT.chalk]],
    ['wainscot', walls.libraryMasonry, [MAT.wood]],
    [
      'shelves',
      walls.libraryWall,
      [MAT.wood, MAT.gold, MAT.blood, MAT.leaf, MAT.ochre, MAT.cloth, MAT.rust],
    ],
    ['carved stone', walls.shrineMasonry, [MAT.stone, MAT.ochre, MAT.mortar]],
    ['ember alcove', walls.shrineWall, [MAT.stone, MAT.ochre, MAT.mortar, MAT.iron, MAT.flame]],
    ['grave slabs', flats.cryptFloor, [MAT.mortar, MAT.stone, MAT.chalk]],
    ['ribbed vault', flats.cryptCeiling, [MAT.chalk, MAT.stone, MAT.ceiling]],
    ['floorboards', flats.keepFloor, [MAT.wood, MAT.iron]],
    ['joists', flats.keepCeiling, [MAT.wood, MAT.ceiling, MAT.iron]],
    ['channel', flats.waterFloor, [MAT.water, MAT.stone, MAT.flag, MAT.mortar, MAT.moss]],
    ['brick vault', flats.waterCeiling, [MAT.mortar, MAT.moss, MAT.ceiling]],
    ['earth', flats.mineFloor, [MAT.dirt, MAT.stone]],
    ['cap beam', flats.mineCeiling, [MAT.wood, MAT.stone, MAT.dirt]],
    ['runner', flats.libraryFloor, [MAT.wood, MAT.iron, MAT.ochre, MAT.blood]],
    ['coffers', flats.libraryCeiling, [MAT.wood]],
    ['checkered tiles', flats.shrineFloor, [MAT.mortar, MAT.sand, MAT.stone]],
    ['rosette', flats.shrineCeiling, [MAT.gold, MAT.ochre, MAT.stone]],
  ] as [string, Tex, Mat[]][])(
    'lays %s in its own materials, the same every time',
    (_, tex, expected) => {
      expect(mats(tex)).toEqual(new Set(expected));
      expect(swatch(tex, SEEDS[0] as number)).toEqual(swatch(tex, SEEDS[0] as number));
      expect(swatch(tex, SEEDS[0] as number)).not.toEqual(swatch(tex, SEEDS[1] as number));
    },
  );

  it('puts skulls and bones in most crypt niches and leaves some empty', () => {
    const inNiche = (seed: number) => walls.cryptWall(17.5 / 64, 22.5 / 64, seed);
    const levels = SEEDS.map((s) => levelOf(inNiche(s)));
    expect(levels.some((l) => l > 0.6)).toBe(true);
    expect(levels.some((l) => l < 0.2)).toBe(true);
  });

  it('lights the keystone and chipped sill above the dark recess without an emitter', () => {
    const at = (x: number, y: number) =>
      walls.cryptWall((x + 0.5) / 64, (y + 0.5) / 64, SEEDS[0] as number);
    expect(matOf(at(16, 4))).toBe(MAT.chalk);
    expect(levelOf(at(16, 4))).toBeGreaterThan(levelOf(at(16, 8)));
    expect(levelOf(at(16, 24))).toBeGreaterThan(levelOf(at(16, 26)));
    expect(matOf(at(6, 8))).toBe(MAT.chalk);
    expect(matOf(at(6, 16))).toBe(MAT.stone);
  });

  it('glows embers in the shrine alcove and runs water out of the culvert', () => {
    expect(matOf(walls.shrineWall(0.5, 44 / 64, 1))).toBe(MAT.flame);
    expect(matOf(walls.waterWall(0.5, 55 / 64, 1))).toBe(MAT.water);
    expect(matOf(walls.waterWall(36 / 64, 55 / 64, 1))).toBe(MAT.stone);
  });

  it('keeps the iron straps above the path and the channel open between the curbs', () => {
    const at = (tex: Tex, x: number, y: number) => tex((x + 0.5) / 64, (y + 0.5) / 64, 1);
    expect(matOf(at(flats.keepCeiling, 13, 15))).toBe(MAT.iron);
    expect(matOf(at(flats.keepCeiling, 13, 22))).toBe(MAT.wood);
    expect(matOf(at(walls.waterWall, 25, 55))).toBe(MAT.iron);
    for (let y = 0; y < 64; y++) {
      expect(matOf(at(flats.waterFloor, 32, y))).toBe(MAT.water);
      for (const x of [20, 43])
        expect(levelOf(at(flats.mineFloor, x, y))).toBeLessThan(
          levelOf(at(flats.mineFloor, 32, y)),
        );
    }
  });

  it('sets each look’s door leaf in its masonry', () => {
    for (const style of ['crypt', 'keep', 'waterworks', 'mine', 'library', 'shrine'] as const) {
      const tex = SITE_TEXTURES[`${style}-door`];
      const masonry = {
        crypt: walls.cryptMasonry,
        keep: walls.keepMasonry,
        waterworks: walls.waterMasonry,
        mine: walls.mineMasonry,
        library: walls.libraryMasonry,
        shrine: walls.shrineMasonry,
      }[style];
      expect(tex(0.05, 0.6, 9, 'door')).toBe(masonry(0.05, 0.6, 9));
      expect(tex(0.5, 0.6, 9, 'door')).toBe(door(0.5, 0.6, 9));
      expect(SITE_TEXTURES[`${style}-wall`]).toBeTypeOf('function');
    }
  });

  it('seeds a styled face by its cell and side, a crawl site’s by its cell', () => {
    const panel = (surface: Panel['surface'], seed: string) => ({ surface, seed }) as Panel;
    expect(surfaceSeed(panel('crypt-wall', '1,2:n'))).toBe(seedOf('1,2:n'));
    expect(surfaceSeed(panel('crypt-wall', '1,2:n'))).not.toBe(
      surfaceSeed(panel('crypt-wall', '1,2:e')),
    );
    expect(surfaceSeed(panel('bulkhead', '1,2:n'))).toBe(seedOf('1,2'));
    expect(surfaceSeed(panel(undefined, '1,2:n'))).toBe(seedOf('1,2:n'));
  });
});
