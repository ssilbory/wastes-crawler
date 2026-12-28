import { describe, expect, it } from 'vitest';
import type { Battle } from '../src/game/cwn/combat/types.ts';
import { battleOnFoot } from '../src/game/cwn/combat/waves.ts';
import { createRng } from '../src/rules/rng.ts';
import { FIGHTS } from '../tools/chrome-fights/fights.ts';
import { autoPlayer, measure, sameAttack } from '../tools/chrome-fights/play.ts';
import { thinker, thinkingTurn } from '../tools/chrome-fights/think.ts';
import { battle, fighter, foe, knife, nth, weapon } from './game/cwn/combat/helpers.ts';

/** Dice that hit and hurt, or miss, forever. */
const always = (best: boolean) => ({
  next: () => 0,
  int: (min: number, max: number) => (best ? max : min),
  state: () => [1, 2, 3, 4] as const,
});
const does = (b: Battle, id: string) => b.log.filter((l) => l.startsWith(`${id} `));

describe('the fights pnpm chrome:fights measures', () => {
  it('are on foot, with operators and foes, each listed once', () => {
    for (const f of FIGHTS) {
      const b = f.begin(createRng('one'), { size: null, rolls: 1 }, 0);
      expect(battleOnFoot(b)).toBe(true);
      expect(b.combatants.some((c) => c.kind === 'operator')).toBe(true);
      expect(b.combatants.some((c) => c.side === 'enemy')).toBe(true);
    }
    const names = FIGHTS.map((f) => `${f.crew} ${f.map} ${f.foes}`);
    expect(new Set(names).size).toBe(names.length);
  });

  it('come out the same from the same seed, and from no fight before', () => {
    const f = nth(FIGHTS, 2);
    const first = measure(f, autoPlayer, 5, 'seed');
    measure(f, sameAttack, 5, 'other');
    expect(measure(f, autoPlayer, 5, 'seed')).toEqual(first);
    expect(first.won).toBeGreaterThan(0);
  });
});

describe('the same attack every turn', () => {
  it('sticks to the first foe standing and the best weapon, with no burst', () => {
    const guns = [
      weapon({ name: 'Popgun', hit: 0 }),
      weapon({ name: 'Rifle', hit: 5, burst: true }),
    ];
    const a = fighter('a', { weapons: guns });
    const b = battle([a, foe('t', { hp: 20 }), foe('u', { hp: 1, morale: null })]);
    sameAttack(b, always(true));
    expect(does(b, 'a')[0]).toMatch(/^a hits t with Rifle/);
    // One shot, before u drops a: a burst would have spent three.
    expect(nth(guns, 1).loaded).toBe(7);
  });

  it('reloads when empty, steps in when nothing reaches, and shoots on with no hope', () => {
    const empty = fighter('a', { hp: 99, weapons: [weapon({ loaded: 0, quickReload: true })] });
    const blade = fighter('c', { hp: 99, weapons: [knife()] });
    const wall = foe('t', { hp: 99, rangedAc: 50, meleeAc: 50, weapons: [], morale: null });
    const b = battle([empty, blade, wall]);
    sameAttack(b, always(false));
    expect(does(b, 'a').slice(0, 2)).toEqual([
      'a reloads Heavy Pistol.',
      'a misses t with Heavy Pistol.',
    ]);
    expect(does(b, 'c').slice(0, 2)).toEqual([
      'c moves in to melee range.',
      'c misses t with Knife.',
    ]);
    expect([b.winner, b.round]).toEqual([null, 51]);
  });
});

describe('the player who thinks', () => {
  it('goes for the foe most worth dropping, from cover, with friends helping', () => {
    const f = nth(FIGHTS, 6);
    const b = f.begin(createRng('think'), { size: null, rolls: 1 }, 0);
    thinker(b, createRng('think'));
    const log = b.log.join('\n');
    expect(log).toMatch(/ takes cover behind /);
    expect(log).toMatch(/ marks /);
    expect(b.winner).not.toBeNull();
  });

  it('gangs up on a foe hard to hit, and strikes for the gang', () => {
    const crew = ['a', 'c', 'd', 'e'].map((id) => fighter(id, { hp: 90, maxHp: 90 }));
    const b = battle([...crew, foe('t', { hp: 60, rangedAc: 20, morale: null })], {
      ground: { place: 'street', spots: [] },
    });
    thinkingTurn(b, always(false));
    expect(b.log.join('\n')).toMatch(/ and . gang up on t\./);
    expect(b.events?.filter((e) => e.gang)).toHaveLength(1);
  });
});
