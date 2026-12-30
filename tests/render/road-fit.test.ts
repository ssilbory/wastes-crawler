import { describe, expect, it } from 'vitest';
import { board } from '../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../src/game/cwn/combat/types.ts';
import { fieldSide } from '../../src/render/cwn-field.ts';
import {
  EDGE,
  fitStrip,
  openingX,
  packedStrip,
  placeAt,
  STRIP_MIN,
  xOf,
} from '../../src/render/road-fit.ts';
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

describe('where a fight opens', () => {
  /** The strip of these, and where a box is centred on it from the rig, in units and in pixels. */
  const open = (all: Combatant[], width: number, scale = 1) => {
    const strip = roadStrip(...sides(all));
    const at = (id: string) => strip.units.find((u) => u.chip.id === id)?.x ?? NaN;
    const from = strip.units.find((u) => u.chip.id === 'rig');
    if (!from) throw new Error('no rig');
    const x = openingX(strip, from, width, scale);
    return { x, at, seen: (id: string) => (at(id) - x) * scale + width / 2 };
  };
  const rig = (patch: Partial<Combatant> = {}) =>
    fighter('rig', { kind: 'vehicle', model: 'car', band: 'close', ...patch });

  it('is halfway from the rig to the nearest foe where both fit', () => {
    const all = [rig(), foe('near', { band: 'close' }), foe('off', { band: 'far' })];
    const { x, at } = open(all, 378, 0.9);
    expect(x).toBeCloseTo((at('rig') + at('near')) / 2);
  });

  it('fits them up to the edges of the box and no further', () => {
    const all = [rig(), foe('near', { band: 'close' })];
    const apart = 250;
    const snug = open(all, apart + 2 * EDGE);
    expect([snug.seen('near'), snug.seen('rig')]).toEqual([EDGE, apart + EDGE]);
    const tight = open(all, apart + 2 * EDGE - 10);
    expect([tight.seen('near'), tight.seen('rig')]).toEqual([EDGE, apart + EDGE]);
  });

  it('keeps the foe at the edge, the rest toward the rig, where they are too far apart', () => {
    const { seen } = open([rig({ band: 'far' }), foe('near', { band: 'far' })], 360, 0.9);
    expect(seen('near')).toBeCloseTo(EDGE);
    expect(seen('rig')).toBeGreaterThan(360);
  });

  it('keeps a foe ahead of the rig at the other edge', () => {
    const strip = roadStrip(...sides([rig({ band: 'far' }), foe('near', { band: 'far' })]));
    const [party, enemy] = ['rig', 'near'].map((id) => strip.units.find((u) => u.chip.id === id));
    if (!party || !enemy) throw new Error('no units');
    const ahead = {
      ...strip,
      units: [
        { ...party, x: enemy.x },
        { ...enemy, x: party.x },
      ],
    };
    const from = ahead.units[0];
    if (!from) throw new Error('no rig');
    expect(party.x - openingX(ahead, from, 360, 1) + 180).toBeCloseTo(360 - EDGE);
    expect(openingX(ahead, from, 900, 1)).toBeCloseTo((party.x + enemy.x) / 2);
  });

  it('leaves room for every column of the riders', () => {
    const car = foe('car', { kind: 'vehicle', model: 'car', band: 'far' });
    const gang = Array.from({ length: 6 }, (_, i) => foe(`g${i}`));
    board(car, gang);
    const strip = packedStrip(...sides([rig(), car, ...gang]), 200);
    const [from, them] = ['rig', 'car'].map((id) => strip.units.find((u) => u.chip.id === id));
    if (!from || !them) throw new Error('no units');
    expect(riderColumns(them.riders.length, them.rows)).toBe(2);
    const x = openingX(strip, from, 360, STRIP_MIN);
    expect((them.x - 100 - x) * STRIP_MIN + 180).toBeGreaterThanOrEqual(0);
  });

  it('passes over foes out of the fight, but not a wreck with someone still up in it', () => {
    const dead = foe('dead', { band: 'melee', status: 'dead' });
    const { x, at } = open([rig(), dead, foe('up', { band: 'close' })], 600);
    expect(x).toBe((at('rig') + at('up')) / 2);
    const wreck = foe('wreck', {
      ...{ kind: 'vehicle', model: 'car', band: 'melee', status: 'destroyed' },
    } as Partial<Combatant>);
    const inside = foe('inside');
    board(wreck, [inside]);
    const still = open([rig(), wreck, inside, foe('up', { band: 'close' })], 600);
    expect(still.x).toBe((still.at('rig') + still.at('wreck')) / 2);
  });

  it('is on the rig with no foe up', () => {
    const gone = open([rig(), foe('dead', { status: 'dead' })], 360);
    expect(gone.x).toBe(gone.at('rig'));
    const alone = open([rig()], 360);
    expect(alone.x).toBe(alone.at('rig'));
  });
});
