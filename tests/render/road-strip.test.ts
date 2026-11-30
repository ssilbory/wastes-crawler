import { describe, expect, it } from 'vitest';
import { fieldSide } from '../../src/render/cwn-field.ts';
import { roadStrip, STRIP_WIDTH, STRIP_X } from '../../src/render/road-strip.ts';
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
