import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regionMap } from '../../src/game/world/region.ts';
import { dayTint } from '../../src/render/hex-art.ts';
import { hexCells, mapPixels, type HexCell } from '../../src/render/hex-view.ts';
import {
  haloHaze,
  haloInk,
  hazeRGBA,
  MIST_LOOP,
  mistHaze,
  mistInk,
  overlandSky,
  townLights,
  type Haze,
} from '../../src/render/overland-sky.ts';
import { ICONS, TOWN_LIGHTS } from '../../src/render/pixel/bitmaps.ts';
import { BEYOND } from '../../src/render/pixel/frame.ts';
import { UNIT } from '../../src/render/pixel/hexgrid.ts';
import { emptyMask } from '../../src/render/pixel/mask.ts';
import { marksFrame, overlandLight, overlandRGBA } from '../../src/render/pixel/overland-marks.ts';
import { FOG, fogFrame, landFrame, layout } from '../../src/render/pixel/overland.ts';
import { glows, type Mat } from '../../src/render/pixel/palette.ts';
import type { Rasterize } from '../../src/render/pixel/sprites.ts';
import { data, world } from '../game/world/helpers.ts';

const SIZE = 18;
const map = regionMap(data, 'borderlands');
const { width, height } = mapPixels(map, SIZE);
const cellsOf = (...visited: string[]) => {
  const w = world();
  w.visited = new Set(visited);
  return hexCells(map, w, [], SIZE);
};
const known = cellsOf('3,8', '4,8', '5,9');
const lit = (cells: HexCell[], quarter: number) => {
  const { windows } = overlandSky(quarter);
  const f = marksFrame(cells, SIZE, width, height, windows > 0);
  return overlandRGBA(f, overlandLight(dayTint(quarter)), windows);
};
const noLines: Rasterize = (s) => emptyMask(s.box.x, s.box.y, s.box.w, s.box.h);
const pixels = Array.from(
  { length: Math.ceil(width / UNIT) * Math.ceil(height / UNIT) },
  (_, i) => i,
);
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) =>
  [0, 1, 2, 3].every((k) => a[i * 4 + k] === b[i * 4 + k]);
const sum = (rgba: Uint8ClampedArray, i: number) =>
  (rgba[i * 4] as number) + (rgba[i * 4 + 1] as number) + (rgba[i * 4 + 2] as number);

describe('what shows at each quarter', () => {
  it('lights windows in the evening and more at night, in any region', () => {
    for (const { weather } of data.content.regions) {
      const windows = [0, 1, 2, 3].map((q) => overlandSky(q, weather).windows);
      expect(windows.slice(0, 2)).toEqual([0, 0]);
      expect(windows[2]).toBeGreaterThan(0);
      expect(windows[3]).toBeGreaterThan(windows[2] as number);
    }
  });

  it('hangs mist over the Borderlands at night and in the morning, and nowhere else', () => {
    for (const { id, weather } of data.content.regions) {
      const mist = id === 'borderlands' ? 'mist' : null;
      expect([0, 1, 2, 3].map((q) => overlandSky(q, weather).weather)).toEqual([
        mist,
        null,
        null,
        mist,
      ]);
    }
  });
});

describe('lit windows', () => {
  it('lie on the dark windows and gate of the town’s own art', () => {
    const at = (rows: string[], test: (ch: string) => boolean) =>
      rows.flatMap((row, y) => [...row].flatMap((ch, x) => (test(ch) ? [`${x},${y}`] : [])));
    expect(at(TOWN_LIGHTS.rows, (ch) => ch !== '.')).toEqual(
      at(ICONS.town.rows, (ch) => ch === 'k'),
    );
  });

  it('shine warm at night, brighter than unlit and than in the evening, and change nothing else', () => {
    const frame = marksFrame(known, SIZE, width, height, true);
    const dark = overlandRGBA(marksFrame(known, SIZE, width, height), overlandLight(dayTint(3)));
    const [evening, night] = [lit(known, 2), lit(known, 3)];
    const lamp = (i: number) => glows(frame.mat[i] as Mat);
    const windows = pixels.filter(lamp);
    for (const i of windows) {
      expect(sum(night, i)).toBeGreaterThan(sum(dark, i) + 200);
      expect(sum(night, i)).toBeGreaterThan(sum(evening, i));
      expect(night[i * 4]).toBeGreaterThan(night[i * 4 + 2] as number);
    }
    expect(windows).toHaveLength(8);
    expect(pixels.filter((i) => !lamp(i) && !same(night, dark, i))).toEqual([]);
  });

  it('leave the daylight art as it was', () => {
    for (const q of [0, 1]) {
      const plain = overlandRGBA(marksFrame(known, SIZE, width, height), overlandLight(dayTint(q)));
      const now = lit(known, q);
      expect(now).toHaveLength(plain.length);
      expect(pixels.filter((i) => !same(now, plain, i))).toEqual([]);
    }
  });

  it('never light a town the party does not know', () => {
    expect(townLights(known, SIZE, false).map((t) => t.key)).toEqual(['3,8']);
    const away = cellsOf('10,10');
    expect(townLights(away, SIZE, false)).toEqual([]);
    expect(marksFrame(away, SIZE, width, height, true).mat.some((m) => glows(m as Mat))).toBe(
      false,
    );
  });

  it('pool below the gate as the chart stands, beside the party in town', () => {
    const [here] = known.filter((c) => c.site);
    const { cx, cy } = here as HexCell;
    const [north] = townLights([{ ...here, party: false } as HexCell], SIZE, false);
    expect(north?.x).toBe(cx);
    expect(north?.y).toBeGreaterThan(cy);
    // West-up, the screen's down is the map's east and its left the map's south.
    const [west] = townLights([{ ...here, party: true } as HexCell], SIZE, true);
    expect(west?.x).toBeGreaterThan(cx);
    expect(west?.y).toBeGreaterThan(cy);
  });

  it('keep the halo under a hex wide, thickest in the middle', () => {
    const halo = haloHaze();
    expect(halo.width * UNIT).toBeLessThan(2 * SIZE);
    expect(halo.at[0]).toBe(0);
    expect(Math.max(...halo.at)).toBe(halo.at[(halo.at.length - 1) / 2]);
    expect(haloInk(0.5).opacity).toBeLessThan(haloInk(1).opacity);
  });
});

describe('mist', () => {
  const haze = mistHaze(width, height, false);

  it('is the same every time and repeats each loop of its drift', () => {
    expect(mistHaze(width, height, false)).toEqual(haze);
    expect(haze.width).toBe(Math.ceil(width / UNIT) + MIST_LOOP);
    const next = (i: number) => i % haze.width >= MIST_LOOP;
    expect(haze.at.some((v, i) => next(i) && v !== haze.at[i - MIST_LOOP])).toBe(false);
  });

  it('drifts one whole loop in its stylesheet, by whole or quarter map pixels', () => {
    const css = readFileSync(
      new URL('../../src/ui/world/overland-sky.css', import.meta.url),
      'utf8',
    );
    const drifts = [...css.matchAll(/translate[XY]\((-?\d+)px\)/g)].map((m) => Number(m[1]));
    expect(drifts).toEqual([MIST_LOOP * UNIT, -MIST_LOOP * UNIT]);
    const steps = [...css.matchAll(/--steps: (\d+)/g)].map((m) => Number(m[1]));
    expect(steps).toEqual([MIST_LOOP * 4, MIST_LOOP]);
  });

  it('is sparse, and lies across the screen either way up', () => {
    const share = haze.at.filter((v) => v > 0).length / haze.at.length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.4);
    /** The longest unbroken stretch of mist along any one row. */
    const longest = (h: Haze) => {
      let best = 0;
      for (let y = 0; y < h.height; y++) {
        let run = 0;
        for (let x = 0; x < h.width; x++) {
          run = (h.at[y * h.width + x] as number) > 0 ? run + 1 : 0;
          best = Math.max(best, run);
        }
      }
      return best;
    };
    const west = mistHaze(width, height, true);
    expect(west.height).toBe(Math.ceil(height / UNIT) + MIST_LOOP);
    expect(longest(haze)).toBeGreaterThan(30);
    expect(longest(west)).toBeLessThan(15);
  });

  it('is covered by fog on every pixel but known land, the ragged edge included', () => {
    const land = landFrame(known, SIZE, width, height, noLines);
    const cover = fogFrame(land);
    const l = layout(known, SIZE, width, height);
    const covered = (i: number) => cover.depth[i] !== BEYOND;
    const isKnown = (i: number) => Boolean(l.cellAt(i)?.terrain);
    expect(pixels.filter((i) => covered(i) !== (land.depth[i] === FOG))).toEqual([]);
    expect(pixels.filter((i) => !isKnown(i) && !covered(i))).toEqual([]);
    expect(pixels.some((i) => isKnown(i) && covered(i))).toBe(true);
    expect(pixels.some((i) => isKnown(i) && !covered(i))).toBe(true);
    // The cover is the land's own fog, so it adds no edge.
    const night = overlandLight(dayTint(3));
    const [under, over] = [overlandRGBA(land, night), overlandRGBA(cover, night)];
    expect(pixels.filter((i) => covered(i) && !same(over, under, i))).toEqual([]);
  });

  it('dims at night, and shades in flat bands for pixel art and softly otherwise', () => {
    const [morning, night] = [mistInk(dayTint(0)), mistInk(dayTint(3))];
    expect(night.opacity).toBeLessThan(morning.opacity);
    expect(night.color).not.toBe(morning.color);
    expect(mistInk().opacity).toBeGreaterThan(morning.opacity);
    const shades = (bands: boolean) =>
      new Set(hazeRGBA(haze, night, bands).filter((_, i) => i % 4 === 3));
    expect(shades(true).size).toBe(4);
    expect(shades(false).size).toBeGreaterThan(20);
    expect(Math.max(...shades(true))).toBeLessThan(255 * 0.3);
  });
});
