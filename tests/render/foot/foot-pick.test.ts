import { describe, expect, it } from 'vitest';
import {
  foesInReach,
  nextAim,
  nextFoe,
  pressOn,
  stillPicked,
} from '../../../src/render/foot/foot-pick.ts';
import { battle, fighter, foe } from '../../game/cwn/combat/helpers.ts';
import { at, SELF, setup } from './setup.ts';

describe('picking someone', () => {
  it('takes the nearest foe first, and the next in turn', () => {
    const b = battle([
      fighter('c'),
      foe('far', { band: 'far' }),
      foe('near', { band: 'melee' }),
      foe('dead', { status: 'dead' }),
    ]);
    expect(foesInReach(b).map((f) => f.id)).toEqual(['near', 'far']);
    expect(nextFoe(b, 'near')).toBe('far');
    expect(nextFoe(b, 'far')).toBe('near');
    expect(nextFoe(b, undefined)).toBe('near');
    expect(nextFoe(battle([fighter('c')]), undefined)).toBeUndefined();
  });

  it('comes back to the foe aimed at from another list, and goes on from their own', () => {
    const [near, mid, far] = [
      foe('near', { band: 'melee' }),
      foe('mid'),
      foe('far', { band: 'far' }),
    ];
    const b = battle([fighter('c'), near, mid, far]);
    expect(nextAim(b, SELF, mid)).toBe('mid');
    expect(nextAim(b, { kind: 'friend', id: 'd' }, mid)).toBe('mid');
    expect(nextAim(b, at('mid'), mid)).toBe('far');
    expect(nextAim(b, at('far'), far)).toBe('near');
    expect(nextAim(battle([fighter('c')]), SELF, undefined)).toBeUndefined();
  });

  it('knows what a press on each one means', () => {
    const { b, c } = setup({}, {}, [
      fighter('op'),
      fighter('out', { status: 'dead' }),
      fighter('dying', { status: 'mortal' }),
      fighter('drone', { kind: 'drone', pilot: 'c' }),
      fighter('other', { kind: 'drone', pilot: 'op' }),
      foe('gone', { status: 'fled' }),
    ]);
    const press = (id: string) => pressOn(b, c, id)?.kind ?? null;
    expect(['c', 't', 'op', 'dying', 'drone'].map(press)).toEqual([
      ...['self', 'foe', 'act', 'friend', 'friend'],
    ]);
    expect(['out', 'other', 'gone', 'nobody'].map(press)).toEqual([null, null, null, null]);
  });

  it('keeps what is picked while it can be, else aims at a foe', () => {
    const dying = fighter('d', { status: 'mortal' });
    const { b, c, t } = setup({}, {}, [dying]);
    const friend = { kind: 'friend', id: 'd' } as const;
    expect(stillPicked(b, c, SELF, t)).toEqual(SELF);
    expect(stillPicked(b, c, friend, t)).toEqual(friend);
    dying.status = 'stable';
    expect(stillPicked(b, c, friend, t)).toEqual(at('t'));
    expect(stillPicked(b, c, at('old'), t)).toEqual(at('t'));
    expect(stillPicked(b, c, null, undefined)).toEqual(SELF);
  });
});
