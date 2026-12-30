import { describe, expect, it } from 'vitest';
import { alongFlat, flat } from '../../../src/render/dungeon-geometry.ts';
import { walkLight } from '../../../src/render/dungeon-light.ts';
import type { Panel } from '../../../src/render/dungeon-panel.ts';
import { placeIn } from '../../../src/render/dungeon-occupants.ts';
import { occupantSprites } from '../../../src/render/pixel/sprites.ts';
import { encounterPortrait } from '../../../src/render/encounter-portrait.ts';
import { newFrame, put } from '../../../src/render/pixel/frame.ts';
import {
  castShadow,
  groundFoe,
  SURFACE,
  LightField,
  scatter,
  surfaceLight,
} from '../../../src/render/pixel/light-field.ts';
import { emptyMask } from '../../../src/render/pixel/mask.ts';
import { MAT } from '../../../src/render/pixel/palette.ts';
import { renderScene } from '../../../src/render/pixel/scene.ts';
import { lightFrame } from '../../../src/render/pixel/shade.ts';
import { poweredStrip } from '../../../src/render/pixel/transit.ts';
import { data } from '../../game/world/helpers.ts';

const quad = flat(0, 0, false);
const floor: Panel = {
  kind: 'floor',
  key: 'floor',
  seed: '0,0',
  points: '',
  quad,
  span: alongFlat(0, quad),
  frame: null,
  fill: '',
  detail: { lines: '', patches: '' },
  breach: null,
  trap: null,
  leaf: null,
};

describe('local light in the pixel view', () => {
  it('dims the tile and bulkhead under a failed strip and leaves a working indicator lit', () => {
    const seeds = Array.from({ length: 64 }, (_, i) => i);
    const on = seeds.find(poweredStrip) as number;
    const off = seeds.find((s) => !poweredStrip(s)) as number;
    for (const panel of [
      { ...floor, surface: 'tile' },
      { ...floor, kind: 'wall', surface: 'bulkhead' },
      { ...floor, kind: 'door', surface: 'utility-door' },
    ] as const) {
      const field = new LightField(2);
      const lit = surfaceLight(field, 0, panel, MAT.steel, on, 0.5, 0.5);
      const dim = surfaceLight(field, 1, panel, MAT.steel, off, 0.5, 0.5);
      expect(dim).toBeLessThan(lit);
      expect(field.source[0]).toBe(MAT.strip);
      expect(field.intensity[0]).toBeGreaterThan(0);
      expect(field.intensity[1]).toBe(0);
      expect(surfaceLight(field, 1, panel, MAT.strip, off, 0, 0)).toBe(1);
    }
  });

  it('breaks reflections into steady streaks, strongest on water', () => {
    const field = new LightField(1);
    const highlights = (
      surface: 'waterworks-floor' | 'relay-floor',
      mat: typeof MAT.water | typeof MAT.steel,
    ) =>
      Array.from({ length: 64 }, (_, y) =>
        surfaceLight(field, 0, { ...floor, surface }, mat, 17, 0.5, y / 64),
      );
    const water = highlights('waterworks-floor', MAT.water);
    const metal = highlights('relay-floor', MAT.steel);
    expect(water).toEqual(highlights('waterworks-floor', MAT.water));
    expect(Math.max(...metal)).toBeGreaterThan(Math.min(...metal));
    expect(Math.max(...water)).toBeGreaterThan(Math.max(...metal));
    expect(Math.min(...water)).toBe(Math.min(...metal));
  });

  it('lets a chest lock glint without casting firelight', () => {
    const item = { kind: 'item' as const, title: 'Chest', figures: [] };
    const occupant = { ...item, pieces: placeIn(item, 1, 0) };
    const sprites = occupantSprites({ ...floor, kind: 'occupant', occupant }, newFrame());
    const materials = sprites.flatMap((sprite) => sprite.layers.map((layer) => layer.mat));
    expect(materials).toContain(MAT.glint);
    expect(materials).not.toContain(MAT.flame);
  });

  it('casts a shadow on the shop floor and clears its warm pool behind a nearer surface', () => {
    const f = newFrame(3, 2);
    const field = (f.field = new LightField(6));
    f.level.fill(1);
    surfaceLight(field, 4, { ...floor, surface: 'shop-floor' }, MAT.iron, 1, 0.5, 0.5);
    expect(field.source[4]).toBe(MAT.flame);
    expect(field.intensity[4]).toBeGreaterThan(0);
    castShadow(f, field, 1, 1, 20);
    expect(f.level[4]).toBeLessThan(0.3);
    expect(field.intensity[4]).toBe(0);
    expect(f.level[3]).toBe(1);
    field.spill(4, MAT.flame, 0.5);
    put(f, 4, MAT.stone, 1, 0);
    expect(field.surface[4]).toBe(0);
    expect(field.intensity[4]).toBe(0);
  });

  it('keeps coloured spill local and off nearer walls and magical darkness', () => {
    const f = newFrame(48, 1);
    const field = (f.field = new LightField(48));
    f.mat.fill(MAT.stone);
    f.depth.fill(1);
    put(f, 0, MAT.signal, 1, 1);
    put(f, 2, MAT.stone, 0, 0);
    put(f, 3, MAT.darkness, 0, 1);
    put(f, 47, MAT.strip, 1, 1);
    scatter(f, field);
    expect(field.intensity[1]).toBeGreaterThan(field.intensity[5] as number);
    expect(field.intensity[2]).toBe(0);
    expect(field.intensity[3]).toBe(0);
    expect(field.intensity[20]).toBe(0);
    const rgba = lightFrame(f, walkLight());
    expect(rgba[4]).toBeGreaterThan(rgba[5] as number);
    expect(rgba[46 * 4 + 1]).toBeGreaterThan(rgba[46 * 4] as number);
  });

  it('anchors a silhouette shadow at the feet inside its sprite box', () => {
    const foes = encounterPortrait(data, [['thug-or-militia']]);
    const scene = renderScene([floor], foes, ({ box }) => emptyMask(box.x, box.y, box.w, box.h));
    const bare = renderScene([floor], [], () => emptyMask(0, 0, 0, 0));
    const feet = 196 * scene.width + 160;
    expect(scene.level[feet]).toBeLessThan(bare.level[feet] as number);
    expect(scene.level[feet + 5 * scene.width]).toBe(bare.level[feet + 5 * scene.width]);
  });

  it('keeps the contact shadow tight and breaks up reflections only on exposed water', () => {
    const f = newFrame(64, 48);
    const field = (f.field = new LightField(f.mat.length));
    f.level.fill(0.5);
    f.mat.fill(MAT.water);
    field.surface.fill(SURFACE.floor);
    const foot = f.width * 7 + 32;
    put(f, foot - 2, MAT.chalk, 0.8, 0);
    put(f, foot + 1, MAT.darkness, 0, 0);
    const far = foot + 12 * f.width;
    f.mat[far] = MAT.stone;
    field.surface[far - 1] = SURFACE.backdrop;
    put(f, far + 1, MAT.foe, 0.5, 0);
    groundFoe(f, field, 32, 7, 96);
    expect(f.level[foot]).toBeLessThan(0.2);
    expect(f.level[foot - 2]).toBeCloseTo(0.8);
    expect(f.level[foot + 1]).toBe(0);
    expect(f.level.slice(far - 1, far + 2)).toEqual(new Float32Array([0.5, 0.5, 0.5]));
    const wet = f.level.slice(far);
    expect(Math.min(...wet)).toBeLessThan(0.5);
    expect(Math.max(...wet)).toBeGreaterThan(0.5);
    expect(f.level.at(-1)).toBe(0.5);
  });

  it('keeps the original cast shadow in Chrome', () => {
    const foes = encounterPortrait(data, [['gnawing-dead']]);
    const chrome = foes.map((foe) => ({ ...foe, campaign: 'chrome' as const }));
    const raster = () => emptyMask(0, 0, 0, 0);
    const foot = 201 * 320 + 160;
    const original = renderScene([floor], chrome, raster);
    expect(renderScene([floor], foes, raster).level[foot]).toBeLessThan(
      original.level[foot] as number,
    );
    expect(original.level[foot]).toBeLessThan(
      renderScene([floor], [], raster).level[foot] as number,
    );
  });

  it('grounds illustrated foes without painting a second sprite or pinning a hovering foe to the floor', () => {
    const foes = encounterPortrait(data, [['gnawing-dead']]);
    const raster = () => {
      throw new Error('unexpected silhouette');
    };
    const ground = renderScene([floor], foes, raster);
    const air = renderScene(
      [floor],
      foes.map((foe) => ({ ...foe, motion: 'hover' })),
      raster,
    );
    const foot = 201 * ground.width + 160;
    expect(ground.level[foot]).toBeLessThan(air.level[foot] as number);
    expect(air.level[foot]).toBe(renderScene([floor], [], raster).level[foot]);
  });
});
