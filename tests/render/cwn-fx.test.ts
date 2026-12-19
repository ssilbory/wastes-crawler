import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../../src/game/cwn/combat/events.ts';
import { battleEffects, flashDelay } from '../../src/render/cwn-fx.ts';

const blow = (actor: string, kind: BattleEvent['kind'], target = 'rig'): BattleEvent => ({
  actor,
  target,
  kind,
  amount: kind === 'hit' || kind === 'shock' ? 2 : 0,
});

describe('Chrome battle animation', () => {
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
