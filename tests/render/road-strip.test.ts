import { describe, expect, it } from 'vitest';
import { fieldSide } from '../../src/render/cwn-field.ts';
import {
  chipBox,
  FLOAT_LINE,
  riderBox,
  roadStrip,
  STRIP_WIDTH,
  STRIP_X,
  unitBase,
  unitFx,
} from '../../src/render/road-strip.ts';
import { board } from '../../src/game/cwn/combat/vehicles.ts';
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

  it('flashes and floats each combatant’s numbers just right of its box, stacked', () => {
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
    expect(unitFx(car, floats)).toEqual([
      {
        id: 'rig',
        flash: 'struck',
        box: chipBox(car.chip),
        floats: [{ text: '-24', kind: 'hit', x: 50, y: 26, delay: 0 }],
      },
      {
        id: 'c',
        flash: 'healed',
        box: riderBox(car.chip, 1),
        floats: [
          { text: 'miss', kind: 'miss', x: 56, y: 54 + 25 + 15 + 11, delay: 0 },
          { text: '+2', kind: 'heal', x: 56, y: 54 + 25 + 15 + 11 + FLOAT_LINE, delay: 0.25 },
        ],
      },
    ]);
    expect(unitFx(walker, floats)).toEqual([]);
  });
});
