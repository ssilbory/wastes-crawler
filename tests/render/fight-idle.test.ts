import { describe, expect, it } from 'vitest';
import { sideView } from '../../src/render/arena-view.ts';
import { standardBattle, who } from '../game/combat/helpers.ts';

describe('movement between blows', () => {
  it('staggers both sides by identity without advancing the battle stream', () => {
    const b = standardBattle([
      ['dire-wolf', 'dire-wolf', 'thug-or-militia', 'manticore', 'hill-giant', 'predator-hulking'],
    ]);
    const seed = b.rng.state();
    const foes = sideView(b, 'enemy');
    const front = foes.rows[0] ?? [];
    expect(front.map((s) => s?.idle?.pose)).toEqual([
      'breathe',
      'breathe',
      'shift',
      'hover',
      'shift',
      'breathe',
    ]);
    expect(front[0]?.idle?.offset).not.toBe(front[1]?.idle?.offset);
    expect(sideView(b, 'party').rows[0]?.[0]?.idle?.pose).toBe('shift');
    expect(sideView(b, 'enemy')).toEqual(foes);
    expect(b.rng.state()).toEqual(seed);
    who(b, 'foe-0-0').row = 1;
    expect(sideView(b, 'enemy').rows[1]?.[0]?.idle).toEqual(front[0]?.idle);
  });

  it('follows temporary flight and stops when a fighter cannot move or the battle ends', () => {
    const b = standardBattle([['dire-wolf']]);
    const pc = who(b, 'Snag');
    const pose = () => sideView(b, 'party').rows[0]?.[0]?.idle?.pose;
    pc.flyingRounds = 2;
    expect(pose()).toBe('hover');
    pc.webbed = 8;
    expect(pose()).toBeUndefined();
    pc.webbed = 0;
    pc.heldBy = 'foe-0-0';
    expect(pose()).toBeUndefined();
    pc.heldBy = null;
    expect(pose()).toBe('hover');
    pc.flyingRounds = 0;
    expect(pose()).toBe('shift');
    for (const status of ['asleep', 'dying', 'stable', 'dead', 'fled', 'out'] as const) {
      pc.status = status;
      expect(pose()).toBeUndefined();
    }
    pc.status = 'active';
    pc.heldRounds = 1;
    expect(pose()).toBeUndefined();
    pc.heldRounds = 0;
    pc.stunned = true;
    expect(pose()).toBeUndefined();
    pc.stunned = false;
    pc.rootedRounds = 1;
    expect(pose()).toBeUndefined();
    pc.rootedRounds = 0;
    b.outcome = 'party';
    expect(pose()).toBeUndefined();
  });

  it('does not give a grounded gargoyle or an unliving beast a breath', () => {
    const b = standardBattle([['gargoyle', 'dire-wolf']]);
    who(b, 'foe-0-0').tags.delete('flying');
    who(b, 'foe-0-1').tags.add('unliving');
    expect(sideView(b, 'enemy').rows[0]?.map((s) => s?.idle)).toEqual([undefined, undefined]);
  });
});
