import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../../src/game/cwn/combat/events.ts';
import { battleEffects, flashDelay } from '../../src/render/fight-cues.ts';

const blow = (actor: string, kind: BattleEvent['kind'], target = 'rig'): BattleEvent => ({
  actor,
  target,
  kind,
  amount: kind === 'hit' || kind === 'shock' ? 2 : 0,
});

describe('battle animation in both games', () => {
  it('pairs the opening volley with the right reactions and ignores old blows on later steps', () => {
    const b = {
      combatants: [],
      events: [blow('a', 'turned'), blow('b', 'miss'), blow('a', 'shock')],
    };
    const original = structuredClone(b);
    const fx = battleEffects(b);
    expect(fx.cues.get('a')).toEqual([
      { kind: 'attack', delay: 0 },
      { kind: 'attack', delay: 0.36 },
    ]);
    expect(fx.cues.get('b')).toEqual([{ kind: 'attack', delay: 0.18 }]);
    expect(fx.cues.get('rig')).toEqual([
      { kind: 'turned', delay: 0.09 },
      { kind: 'miss', delay: 0.27 },
      { kind: 'shock', delay: 0.45 },
    ]);
    expect(flashDelay(fx.numbers.get('rig'), 'struck')).toBe(0.45);
    expect(flashDelay(undefined, null)).toBe(0);
    expect(fx.numbers.get('rig')?.map((f) => f.delay)).toEqual([0.09, 0.27, 0.45]);
    expect(battleEffects(b, 2).cues.get('a')).toEqual([{ kind: 'attack', delay: 0 }]);
    expect(battleEffects(b, 3).cues.size).toBe(0);
    expect(b).toEqual(original);
  });

  it('times a lethal hit after a dodge without flashing damage on the miss', () => {
    const fx = battleEffects(
      {
        events: [blow('foe-0-0', 'miss', 'pc-0'), blow('foe-0-1', 'hit', 'pc-0')],
        combatants: [{ id: 'pc-0', hp: 0 }],
      },
      0,
      new Map([['pc-0', 1]]),
    );
    expect(fx.cues.get('pc-0')).toEqual([
      { kind: 'miss', delay: 0.09 },
      { kind: 'hit', delay: 0.27 },
    ]);
    expect(fx.numbers.get('pc-0')).toEqual([
      { kind: 'miss', text: 'miss', delay: 0.09 },
      { kind: 'hit', text: '-2', delay: 0.27 },
    ]);
  });

  it('still shows HP changes when a fantasy battle has no event log', () => {
    const combatants = [{ id: 'pc-1', hp: 7 }];
    const fx = battleEffects({ combatants, events: null }, 0, new Map([['pc-1', 4]]));
    expect([...fx.cues]).toEqual([['pc-1', [{ kind: 'heal', delay: 0 }]]]);
    expect(fx.numbers.get('pc-1')).toEqual([{ kind: 'heal', delay: 0, text: '+3' }]);
  });

  it('keeps the latest blows per target and bounds the duration of auto-resolve', () => {
    const events = [
      blow('first', 'hit'),
      blow('second', 'hit', 'other'),
      ...Array.from({ length: 6 }, (_, i) => blow(String(i), 'hit')),
    ];
    const fx = battleEffects({ combatants: [], events });
    expect([...fx.cues.keys()]).toEqual(['second', 'other', '2', 'rig', '3', '4', '5']);
    expect(fx.numbers.get('rig')?.map((f) => f.delay)).toEqual([0.27, 0.45, 0.63, 0.81]);
    expect(fx.cues.get('5')).toEqual([{ kind: 'attack', delay: 0.72 }]);
  });

  it('shows unexplained damage and healing without inventing attackers', () => {
    const combatants = [
      { id: 'rig', hp: 3 },
      { id: 'a', hp: 6 },
    ];
    const before = new Map([
      ['rig', 10],
      ['a', 4],
    ]);
    const fx = battleEffects({ combatants }, 0, before);
    expect(fx.cues.get('rig')).toEqual([{ kind: 'harm', delay: 0 }]);
    expect(fx.cues.get('a')).toEqual([{ kind: 'heal', delay: 0 }]);
    const events = ['first', 'second', 'third', 'last'].map((id) => blow(id, 'miss'));
    const mixed = battleEffects({ combatants, events }, 0, before);
    expect(mixed.cues.has('first')).toBe(false);
    expect(mixed.numbers.get('rig')?.at(-1)).toEqual({ kind: 'harm', text: '-7', delay: 0.54 });
  });
});
