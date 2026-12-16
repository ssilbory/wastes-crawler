import { describe, expect, it } from 'vitest';
import { board } from '../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../src/game/cwn/combat/types.ts';
import { fieldSide } from '../../src/render/cwn-field.ts';
import { fitStrip, packedStrip, placeAt, STRIP_MIN, xOf } from '../../src/render/road-fit.ts';
import {
  CLOSE_LETTERS,
  heightOf,
  riderBox,
  riderColumns,
  roadStrip,
  STRIP_WIDTH,
  type Strip,
} from '../../src/render/road-strip.ts';
import { battle, fighter, foe } from '../game/cwn/combat/helpers.ts';

// The road strip in a box on screen (Sam's ask: readable on a phone, dragged sideways).
const sizes = [{ id: 'car', size: 'medium' }];
const sides = (all: Combatant[]) => {
  const b = battle(all);
  return [fieldSide(b, 'party', sizes), fieldSide(b, 'enemy', sizes)] as const;
};
const crowd = () => {
  const rig = fighter('rig', { kind: 'vehicle', model: 'car', band: 'far' });
  const crew = Array.from({ length: 9 }, (_, i) => fighter(`p${i}`));
  board(rig, crew);
  const cars = Array.from({ length: 12 }, (_, i) =>
    foe(`e${i}`, { kind: 'vehicle', model: 'car', band: 'far' }),
  );
  return [rig, ...crew, ...cars, foe('near', { band: 'melee' })];
};
/** Each unit's edges, its riders' columns included. */
const edges = (s: Strip) =>
  s.units.map((u) => {
    const half = (riderColumns(u.riders.length, u.rows) * 100) / 2;
    return { left: u.x - half, right: u.x + half, top: u.y, bottom: u.y + heightOf(u) };
  });

describe('the strip packed to a height', () => {
  it('keeps every unit inside it, and none over another', () => {
    const strip = packedStrip(...sides(crowd()), 200);
    expect(strip.units).toHaveLength(14);
    expect(strip.height).toBeLessThanOrEqual(200);
    expect(strip.width).toBeGreaterThan(STRIP_WIDTH);
    const all = edges(strip);
    all.forEach((a, i) => {
      expect([a.left >= 0, a.right <= strip.width, a.bottom <= strip.height]).toEqual([
        true,
        true,
        true,
      ]);
      for (const b of all.slice(i + 1))
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
    });
    expect(strip.letters).toEqual(CLOSE_LETTERS);
  });

  it('stacks a band in one column while the height lasts', () => {
    const { units } = packedStrip(...sides([foe('a'), foe('b'), foe('c')]), 600);
    expect(new Set(units.map((u) => u.x)).size).toBe(1);
    expect(new Set(units.map((u) => u.y)).size).toBe(3);
  });

  it('puts the riders in as many columns as the height asks', () => {
    const [party, enemy] = sides(crowd());
    const rig = packedStrip(party, enemy, 200).units.find((u) => u.chip.id === 'rig');
    if (!rig) throw new Error('no rig');
    expect(rig.rows).toBe(4);
    const boxes = rig.riders.map((_, i) => riderBox(rig.chip, i, 9, rig.rows));
    expect(boxes.map((x) => x.x)).toEqual([-148, -148, -148, -148, -48, -48, -48, -48, 52]);
    expect(boxes[4]?.y).toBe(boxes[0]?.y);
  });

  it('names the bands in order across the road, melee once', () => {
    const { bands, width } = packedStrip(...sides([]), 300);
    expect(width).toBe(STRIP_WIDTH);
    expect([...bands].sort((a, b) => a.x - b.x).map((x) => x.text)).toEqual([
      '‹ Extreme',
      '‹ Far',
      '‹ Close',
      'Melee',
      'Close ›',
      'Far ›',
      'Extreme ›',
    ]);
  });
});

describe('the strip for a box', () => {
  const few = () => [fighter('a'), foe('x')];
  it('is drawn at its own size until the box is measured', () => {
    const [party, enemy] = sides(few());
    expect(fitStrip(party, enemy, null)).toEqual({ strip: roadStrip(party, enemy), scale: 1 });
  });

  it('is drawn whole and as wide as the box, where that can be read', () => {
    const [party, enemy] = sides(few());
    const { strip, scale } = fitStrip(party, enemy, { width: 1200, height: 600 });
    expect([strip.width, scale]).toEqual([STRIP_WIDTH, 1.2]);
    // Held to the height it has.
    expect(fitStrip(party, enemy, { width: 1200, height: strip.height }).scale).toBe(1);
  });

  it('runs on past a narrow box at full size', () => {
    const [party, enemy] = sides(few());
    expect(fitStrip(party, enemy, { width: 320, height: 400 })).toEqual({
      strip: roadStrip(party, enemy),
      scale: 1,
    });
  });

  it('packs a crowd at the smallest size that can be read', () => {
    const [party, enemy] = sides(crowd());
    const box = { width: 360, height: 180 };
    const { strip, scale } = fitStrip(party, enemy, box);
    expect(scale).toBe(STRIP_MIN);
    expect(strip.height * scale).toBeLessThanOrEqual(box.height);
    // Too low for even one vehicle: it shrinks rather than run off the foot.
    const low = fitStrip(party, enemy, { width: 360, height: 90 });
    expect(low.scale).toBeLessThan(STRIP_MIN);
    expect(low.strip.height * low.scale).toBeCloseTo(90);
  });

  it('draws the whole road when the box has no height to fit', () => {
    const [party, enemy] = sides(crowd());
    const { strip, scale } = fitStrip(party, enemy, { width: 360, height: 0 });
    expect(scale).toBe(1);
    expect(strip.width).toBe(STRIP_WIDTH);
  });
});

describe('a place on the road', () => {
  it('keeps to the unit nearest it as the strip is drawn afresh', () => {
    const before = packedStrip(...sides(crowd()), 300);
    const after = packedStrip(...sides(crowd()), 200);
    const rig = (s: Strip) => s.units.find((u) => u.chip.id === 'rig')?.x ?? NaN;
    expect(rig(after)).not.toBe(rig(before));
    expect(xOf(after, placeAt(before, rig(before) + 7))).toBe(rig(after) + 7);
  });

  it('is lost with its unit, and a bare road keeps the distance along it', () => {
    const road = packedStrip(...sides([fighter('a'), foe('x')]), 300);
    const bare = packedStrip(...sides([]), 300);
    expect(xOf(bare, placeAt(road, 10))).toBeNull();
    expect(xOf(road, placeAt(bare, 10))).toBe(10);
  });
});
