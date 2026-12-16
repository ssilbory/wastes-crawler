import { describe, expect, it } from 'vitest';
import { fieldSide } from '../../src/render/cwn-field.ts';
import type { Float } from '../../src/render/fight-fx.ts';
import {
  chipBox,
  CLOSE_LETTERS,
  FLOAT_LINE,
  FLOAT_ROOM,
  FLOAT_TOP,
  FLOAT_X,
  riderBox,
  roadStrip,
  STRIP_WIDTH,
  STRIP_X,
  unitBase,
  unitFx,
  type StripFloat,
  type StripUnit,
} from '../../src/render/road-strip.ts';
import { board } from '../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe } from '../game/cwn/combat/helpers.ts';

// The road fight's strip (Sam's ask, 2026-11-29): units by range band, the crew in front.
const sizes = [{ id: 'car', size: 'medium' }];

describe('the road strip', () => {
  it('puts each unit at its band’s spot, riders adding to a vehicle’s height', () => {
    const rig = fighter('rig', { kind: 'vehicle', model: 'car', band: 'far' });
    const a = fighter('a');
    const c = fighter('c');
    board(rig, [a, c]);
    const walker = fighter('w', { band: 'close' });
    const b = battle([rig, a, c, walker, foe('f', { band: 'extreme' })]);
    const s = roadStrip(fieldSide(b, 'party', sizes), fieldSide(b, 'enemy', sizes));
    expect(s.width).toBe(STRIP_WIDTH);
    expect(s.units.map((u) => [u.chip.id, u.x, u.y, u.riders.length])).toEqual([
      ['w', STRIP_X.party.close, 30, 0],
      ['rig', STRIP_X.party.far, 30, 2],
      ['f', STRIP_X.enemy.extreme, 30, 0],
    ]);
    // The rig: 82, and 15 a rider; then the gap and the bottom margin.
    expect(s.height).toBe(30 + 82 + 30 + 8 + 14);
  });

  it('zig-zags three or more in a band, the second column half a unit down', () => {
    const b = battle([fighter('a'), foe('x'), foe('y'), foe('z')]);
    const s = roadStrip(fieldSide(b, 'party', sizes), fieldSide(b, 'enemy', sizes));
    const x = STRIP_X.enemy.close;
    expect(s.units.slice(1).map((u) => [u.x, u.y])).toEqual([
      [x - 48, 30],
      [x + 48, 63],
      [x - 48, 104],
    ]);
    expect(s.height).toBe(104 + 66 + 8 + 14);
  });

  it('names each band over its spot, and cuts names shorter once units stand side by side', () => {
    const one = battle([fighter('a')]);
    const s = roadStrip(fieldSide(one, 'party', sizes), fieldSide(one, 'enemy', sizes));
    expect(s.bands).toContainEqual({ text: 'Melee', x: STRIP_WIDTH / 2 });
    expect(s.bands).toContainEqual({ text: 'Far ›', x: STRIP_X.party.far });
    expect(s.bands).toContainEqual({ text: '‹ Far', x: STRIP_X.enemy.far });
    expect(s.letters).toEqual({ name: 24, rider: 16 });
    const b = battle([foe('x'), foe('y'), foe('z')]);
    expect(roadStrip(fieldSide(b, 'party', sizes), fieldSide(b, 'enemy', sizes)).letters).toEqual(
      CLOSE_LETTERS,
    );
  });

  it('is at least one vehicle tall when empty', () => {
    const s = roadStrip(
      fieldSide(battle([]), 'party', sizes),
      fieldSide(battle([]), 'enemy', sizes),
    );
    expect([s.units, s.height]).toEqual([[], 30 + 82 + 14]);
  });
});

describe('the road strip’s flashes and floating numbers', () => {
  const rig = fighter('rig', { kind: 'vehicle', model: 'car', band: 'far' });
  const [a, c] = [fighter('a'), fighter('c')];
  board(rig, [a, c]);
  const b = battle([rig, a, c, foe('f')]);
  const [car, walker] = [
    fieldSide(b, 'party', sizes).far[0],
    fieldSide(b, 'enemy', sizes).close[0],
  ];

  it('boxes a vehicle taller than someone on foot, and each rider’s line under it', () => {
    if (!car || !walker) throw new Error('no units');
    expect([unitBase(car.chip), unitBase(walker.chip)]).toEqual([54, 42]);
    expect(chipBox(car.chip)).toEqual({ x: -48, y: 0, width: 96, height: 66 });
    expect(chipBox(walker.chip).height).toBe(54);
    expect(riderBox(car.chip, 1)).toEqual({ x: -48, y: 54 + 25 + 15, width: 96, height: 14 });
  });

  it('floats each combatant’s numbers beside its box, in one column within the unit', () => {
    if (!car || !walker) throw new Error('no units');
    const floats = new Map([
      ['rig', [{ text: '-24', kind: 'hit' as const }]],
      [
        'c',
        [
          { text: 'miss', kind: 'miss' as const },
          { text: '+2', kind: 'heal' as const },
        ],
      ],
      ['a', []],
    ]);
    // The rig with two riders is 82 + 2 × 15 tall: c's second number rises to stay inside.
    expect(unitFx({ ...car, floatSide: 'right' }, floats)).toEqual([
      {
        id: 'rig',
        flash: 'struck',
        box: chipBox(car.chip),
        floats: [{ text: '-24', kind: 'hit', x: FLOAT_X, y: 26, anchor: 'start', delay: 0 }],
      },
      {
        id: 'c',
        flash: 'healed',
        box: riderBox(car.chip, 1),
        floats: [
          {
            text: 'miss',
            kind: 'miss',
            x: FLOAT_X,
            y: 112 - FLOAT_LINE,
            anchor: 'start',
            delay: 0,
          },
          { text: '+2', kind: 'heal', x: FLOAT_X, y: 112, anchor: 'start', delay: 0.25 },
        ],
      },
    ]);
    expect(unitFx({ ...walker, floatSide: 'left' }, floats)).toEqual([]);
  });
});

describe('riders in columns', () => {
  it('puts their numbers outside the last column', () => {
    const rig = fighter('rig', { kind: 'vehicle', model: 'car', band: 'far' });
    const crew = ['a', 'c', 'd'].map((id) => fighter(id));
    board(rig, crew);
    const unit = fieldSide(battle([rig, ...crew]), 'party', sizes).far[0];
    if (!unit) throw new Error('no unit');
    const floats = new Map([['d', [{ text: '-1', kind: 'hit' as const }]]]);
    const [fx] = unitFx({ ...unit, rows: 2, floatSide: 'left' }, floats);
    expect(fx?.box).toEqual(riderBox(unit.chip, 2, 3, 2));
    expect(fx?.floats[0]?.x).toBe(-FLOAT_X - 50);
  });
});

describe('where the road strip’s numbers float', () => {
  const hit = (n: number): Float[] =>
    Array.from({ length: n }, (_, i) => ({ text: `-1${i} Shock`, kind: 'shock' as const }));
  /** Each unit's floats, from every combatant on the strip struck `n` times. */
  const fx = (all: Combatant[], n = 1) => {
    const b = battle(all);
    const s = roadStrip(fieldSide(b, 'party', sizes), fieldSide(b, 'enemy', sizes));
    const floats = new Map(all.map((c) => [c.id, hit(n)]));
    return { s, fx: s.units.map((u) => [u, unitFx(u, floats).flatMap((f) => f.floats)] as const) };
  };
  /** How far along the road a float reaches, left and right. */
  const reach = (u: StripUnit, f: StripFloat) => {
    const at = u.x + f.x;
    return f.anchor === 'start' ? [at, at + FLOAT_ROOM] : [at - FLOAT_ROOM, at];
  };

  it('points the crew’s numbers right and the foes’ left, clear of each other in melee', () => {
    const { fx: units } = fx([fighter('p', { band: 'melee' }), foe('e', { band: 'melee' })]);
    const [[p, pf], [e, ef]] = units as [
      readonly [StripUnit, StripFloat[]],
      readonly [StripUnit, StripFloat[]],
    ];
    expect([p.floatSide, e.floatSide]).toEqual(['right', 'left']);
    const [pLeft] = reach(p, pf[0] as StripFloat);
    const [, eRight] = reach(e, ef[0] as StripFloat);
    // Each side's numbers stay off the other's box.
    expect(pLeft).toBeGreaterThanOrEqual(e.x + chipBox(e.chip).width / 2);
    expect(eRight).toBeLessThanOrEqual(p.x - chipBox(p.chip).width / 2);
  });

  it('keeps the extreme band’s numbers on the road, alone or in two columns', () => {
    const ends = (n: number) => [
      ...Array.from({ length: n }, (_, i) => fighter(`p${i}`, { band: 'extreme' })),
      ...Array.from({ length: n }, (_, i) => foe(`e${i}`, { band: 'extreme' })),
    ];
    for (const n of [1, 3]) {
      const { fx: units } = fx(ends(n));
      expect(units).toHaveLength(2 * n);
      for (const [u, floats] of units) {
        expect(floats).toHaveLength(1);
        const [left, right] = reach(u, floats[0] as StripFloat);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(STRIP_WIDTH);
      }
    }
    // Alone, each turns back from the road's end; in two columns, each column faces outward
    // unless that runs off the end.
    expect(fx(ends(1)).fx.map(([u]) => u.floatSide)).toEqual(['left', 'right']);
    expect(fx(ends(3)).fx.map(([u]) => u.floatSide)).toEqual([
      'left',
      'left',
      'left',
      'right',
      'right',
      'right',
    ]);
  });

  it('turns two columns’ numbers outward', () => {
    const three = ['x', 'y', 'z'].map((id) => fighter(id, { band: 'close' }));
    expect(fx(three).fx.map(([u]) => u.floatSide)).toEqual(['left', 'right', 'left']);
  });

  it('stacks a vehicle’s and its riders’ numbers without overlap, inside the strip', () => {
    const rig = fighter('rig', { kind: 'vehicle', model: 'car', band: 'far' });
    const crew = ['a', 'c', 'd'].map((id) => fighter(id));
    board(rig, crew);
    const { s, fx: units } = fx([rig, ...crew], 4);
    const [[u, floats]] = units as [readonly [StripUnit, StripFloat[]]];
    const ys = floats.map((f) => f.y);
    // 82 + 3 × 15 tall: room for seven numbers, so each of the four keeps its latest.
    expect(ys).toHaveLength(7);
    expect(ys[0]).toBeGreaterThanOrEqual(FLOAT_TOP);
    ys.slice(1).forEach((y, i) => expect(y - (ys[i] as number)).toBeGreaterThanOrEqual(FLOAT_LINE));
    expect(Math.max(...ys)).toBeLessThanOrEqual(82 + 3 * 15);
    expect(u.y + Math.max(...ys)).toBeLessThanOrEqual(s.height - 14);
    const fxs = unitFx(u, new Map([rig, ...crew].map((c) => [c.id, hit(4)])));
    expect(fxs.map((f) => [f.id, f.floats.map((x) => x.text)])).toEqual([
      ['rig', ['-13 Shock']],
      ['a', ['-12 Shock', '-13 Shock']],
      ['c', ['-12 Shock', '-13 Shock']],
      ['d', ['-12 Shock', '-13 Shock']],
    ]);
  });
});
