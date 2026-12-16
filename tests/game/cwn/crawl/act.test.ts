import { describe, expect, it } from 'vitest';
import { whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoResolve } from '../../../../src/game/cwn/combat/ai.ts';
import { battle } from '../combat/helpers.ts';
import { disarmTrap, lootCache, workLock } from '../../../../src/game/cwn/crawl/act.ts';
import {
  beginCrawlFight,
  endCrawlFight,
  sentryCombatant,
} from '../../../../src/game/cwn/crawl/fight.ts';
import { groupSize } from '../../../../src/game/cwn/wastes/meetings.ts';
import { harm } from '../../../../src/game/cwn/crawl/hazards.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite, stepCrew, takeStairs, turnCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import type { Rng } from '../../../../src/rules/rng.ts';

/** The faces given, then the highest face of every die: no wanderers, no surprises. */
const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
const s = (faces: number[]) => scriptedThen(faces, high);
import { nth } from '../combat/helpers.ts';
import { operator } from '../wastes/helpers.ts';
import { atSite, crawlCtx, lead } from './helpers.ts';

const inside = (ops?: Parameters<typeof atSite>[0]) => {
  const w = atSite(ops);
  enterSite(crawlCtx, w);
  return w;
};
const crawl = (w: ReturnType<typeof atSite>) => w.crawl as NonNullable<typeof w.crawl>;

describe('loot, locks, and traps', () => {
  it('loots a cache into the stash, the jerrycans, and the lead’s pack, once', () => {
    const w = inside();
    expect(lootCache(crawlCtx, w, createRng('x'))).toBe('there’s nothing to loot here');
    stepCrew(crawlCtx, w, s([]), 'forward');
    w.rig.spare = 0;
    expect(lootCache(crawlCtx, w, s([1, 1, 1, 1, 1, 1, 1]))).toBeNull();
    expect(w.stash).toMatchObject({
      bullets: 0 + 1,
      scrap: 2,
      components: 1,
      implants: [{ id: 'skinmod' }],
    });
    expect(w.rig.spare).toBe(1);
    expect(nth(w.crew, 0).inventory.find((i) => i.id === 'lockpicks')?.quantity).toBe(2);
    expect(w.log.at(-1)).toBe(
      'The crew finds 1 bullets, 2 scrap, 1 components, and 1 fuel, and binoculars, lockpicks, skinmod (cyber).',
    );
    expect(lootCache(crawlCtx, w, createRng('x'))).toBe('there’s nothing to loot here');
  });

  it('picks a locked door with the better of Sneak and lockpicks or Fix and tools, 10 minutes a try', () => {
    const w = inside();
    stepCrew(crawlCtx, w, s([]), 'forward');
    expect(workLock(crawlCtx, w, s([]), 'pick')).toBe('there’s no lock here');
    stepCrew(crawlCtx, w, s([]), 'forward');
    expect(workLock(crawlCtx, w, s([1, 1]), 'pick')).toBeNull();
    expect(w.log.at(-1)).toBe('a works at the door, without luck.');
    expect(crawl(w).minutes).toBe(12);
    expect(workLock(crawlCtx, w, s([4, 3]), 'pick')).toBeNull();
    expect(w.log.at(-1)).toBe('a works at the door, and it opens.');
    expect(workLock(crawlCtx, w, s([]), 'pick')).toBe('there’s no lock here');
  });

  it('needs a tool to pick, but anyone can force, and forcing makes noise', () => {
    const w = inside([operator('b', { skills: {} })]);
    stepCrew(crawlCtx, w, s([]), 'forward');
    stepCrew(crawlCtx, w, s([]), 'forward');
    expect(workLock(crawlCtx, w, s([]), 'pick')).toBe(
      'picking a lock takes lockpicks or a tool kit',
    );
    // Str +1, Exert untrained: 6 + 6 + 1 - 1 opens it; the noise brings a check (1: wanderers).
    expect(workLock(crawlCtx, w, s([6, 6, 1, 1]), 'force')).toBeNull();
    expect(w.log.slice(-2)).toEqual([
      'b tries to force the door, and it opens.',
      'Footsteps: something is coming.',
    ]);
    expect(workLock(crawlCtx, w, s([]), 'force')).toBe('deal with the foes first');
  });

  it('cracks a safe for its loot', () => {
    const w = inside();
    turnCrew(w, 'right');
    stepCrew(crawlCtx, w, s([]), 'forward');
    expect(workLock(crawlCtx, w, s([4, 4]), 'pick')).toBeNull();
    expect(w.stash.scrap).toBe(5);
    expect(here(crawlCtx, w).state.done).toContain('0:0,1:safe');
  });

  it('disarms a spotted trap with Fix, or sets it off on the one trying', () => {
    const w = inside();
    stepCrew(crawlCtx, w, s([]), 'forward');
    turnCrew(w, 'right');
    expect(disarmTrap(crawlCtx, w, s([]))).toBe('there’s no spotted trap ahead');
    turnCrew(w, 'left');
    expect(disarmTrap(crawlCtx, w, s([]))).toBe('there’s no spotted trap ahead');
    turnCrew(w, 'right');
    stepCrew(crawlCtx, w, s([6, 6]), 'forward');
    expect(disarmTrap(crawlCtx, w, s([4, 3]))).toBeNull();
    expect(w.log.at(-1)).toBe('a disarms the tripwire shotgun.');
    const f = inside();
    stepCrew(crawlCtx, f, s([]), 'forward');
    turnCrew(f, 'right');
    stepCrew(crawlCtx, f, s([6, 6]), 'forward');
    disarmTrap(crawlCtx, f, s([1, 1, 1, 1, 1, 1]));
    expect(f.log.at(-1)).toBe('A tripwire shotgun goes off on a: 3 damage.');
    expect(stepCrew(crawlCtx, f, s([]), 'forward')).toBeNull();
  });

  it('can kill a lone crew', () => {
    const w = inside([lead({ hp: 1 })]);
    stepCrew(crawlCtx, w, s([]), 'forward');
    turnCrew(w, 'right');
    stepCrew(crawlCtx, w, s([6, 6]), 'forward');
    disarmTrap(crawlCtx, w, s([1, 1, 1]));
    expect([w.over, w.crawl]).toEqual([true, null]);
  });

  it('can kill a lone crew walking into a trap', () => {
    const w = inside([lead({ hp: 1, skills: {} })]);
    stepCrew(crawlCtx, w, s([]), 'forward');
    turnCrew(w, 'right');
    expect(stepCrew(crawlCtx, w, s([1, 1, 1, 1, 1, 1]), 'forward')).toBeNull();
    expect(w.over).toBe(true);
  });

  it('won’t work without a crawl or with foes about', () => {
    const w = atSite();
    expect(lootCache(crawlCtx, w, createRng('x'))).toBe('the crew isn’t in a site');
    expect(workLock(crawlCtx, w, createRng('x'), 'pick')).toBe('the crew isn’t in a site');
    expect(disarmTrap(crawlCtx, w, createRng('x'))).toBe('the crew isn’t in a site');
  });
});

describe('fights inside', () => {
  it('fights placed foes on foot, close, and they stay beaten', () => {
    const w = inside();
    Object.assign(crawl(w), {
      at: { x: 3, y: 0 },
      fight: {
        key: '0:3,0:foes',
        foes: nth(crawlCtx.crawl.sites.at(-1)?.wanderers ?? [], 0),
        sentry: null,
        rung: null,
        count: 2,
      },
    });
    const b = beginCrawlFight(crawlCtx, w, createRng('f'));
    expect(b.combatants.filter((c) => c.side === 'enemy')).toHaveLength(2);
    expect(b.combatants.every((c) => c.band === 'close' && c.aboard === null)).toBe(true);
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endCrawlFight(crawlCtx, w, b, createRng('l'));
    expect(crawl(w).fight).toBeNull();
    expect(here(crawlCtx, w).state.done).toContain('0:3,0:foes');
    expect(w.stash.bullets).toBe(2);
  });

  it('fights a sentry gun that can’t move, and wanderers leave nothing placed behind', () => {
    const w = inside();
    crawl(w).fight = {
      key: '1:1,0:sentry',
      foes: null,
      sentry: 'sentry-rifle',
      rung: null,
      count: 1,
    };
    const b = beginCrawlFight(crawlCtx, w, createRng('f'));
    const gun = b.combatants.find((c) => c.id === 'sentry-rifle');
    expect(gun).toMatchObject({ kind: 'machine', fixed: true, hp: 12 });
    b.turn = 'enemy';
    expect(whyNot(b, { kind: 'move', actor: 'sentry-rifle', toward: true })).toBe(
      'it’s bolted in place',
    );
    b.winner = 'party';
    endCrawlFight(crawlCtx, w, b, createRng('l'));
    expect(w.log.at(-1)).toBe('The sentry gun is scrap.');
    const won = inside();
    won.crawl = {
      ...crawl(won),
      fight: {
        key: null,
        foes: nth(crawlCtx.crawl.sites.at(-1)?.wanderers ?? [], 0),
        sentry: null,
        rung: null,
        count: 1,
      },
    };
    const wb = beginCrawlFight(crawlCtx, won, createRng('f'));
    wb.winner = 'party';
    endCrawlFight(crawlCtx, won, wb, createRng('l'));
    expect(here(crawlCtx, won).state.done).toEqual([]);
    const lost = inside();
    lost.crawl = {
      ...crawl(lost),
      fight: {
        key: null,
        foes: nth(crawlCtx.crawl.sites.at(-1)?.wanderers ?? [], 0),
        sentry: null,
        rung: null,
        count: 1,
      },
    };
    const l = beginCrawlFight(crawlCtx, lost, createRng('f'));
    l.winner = 'enemy';
    endCrawlFight(crawlCtx, lost, l, createRng('l'));
    expect([lost.over, lost.crawl]).toEqual([true, null]);
    expect(() => beginCrawlFight(crawlCtx, inside(), createRng('f'))).toThrow('no fight');
  });

  it('counts a won fight against its foes, but not one the crew got away from', () => {
    const fight = (escaped: boolean) => {
      const w = inside();
      crawl(w).fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
      const b = beginCrawlFight(crawlCtx, w, createRng('f'));
      b.winner = 'party';
      b.escaped = escaped;
      endCrawlFight(crawlCtx, w, b, createRng('l'));
      return w.foes;
    };
    expect(fight(false)).toEqual({ 'sentry:sentry-rifle': { met: 1, beaten: 1 } });
    expect(fight(true)).toEqual({ 'sentry:sentry-rifle': { met: 1, beaten: 0 } });
  });

  it('plays a whole sentry fight out', () => {
    const w = inside();
    crawl(w).fight = {
      key: '1:1,0:sentry',
      foes: null,
      sentry: 'sentry-hmg',
      rung: null,
      count: 1,
    };
    const b = beginCrawlFight(crawlCtx, w, createRng('s'));
    autoResolve(b, createRng('s'));
    expect(b.winner).not.toBeNull();
    expect(sentryCombatant(crawlCtx.data, nth(crawlCtx.crawl.sentries, 1)).weapons[0]?.heavy).toBe(
      true,
    );
    expect(battle([]).combatants).toEqual([]);
  });
});

describe('group sizes and blocked stairs', () => {
  it('rolls dice for a group, at least one, and waits out a fight before the stairs', () => {
    expect(
      groupSize(s([1]), {
        ...nth(nth(crawlCtx.crawl.sites, 0).wanderers, 0),
        count: { count: 1, sides: 3, modifier: -2 },
      }),
    ).toBe(1);
    const w = inside();
    crawl(w).fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    expect(takeStairs(crawlCtx, w, s([]))).toBe('deal with the foes first');
  });
});

describe('hurt outside a fight (2.5.1)', () => {
  it('stabilizes the downed with the best medic, Frail; the Frail and the unaided die', () => {
    const w = atSite([lead(), operator('b', { skills: { heal: 0 } })]);
    harm(crawlCtx, w, createRng('x'), 'b', 0);
    harm(crawlCtx, w, createRng('x'), 'b', 1);
    expect(w.crew.map((o) => o.hp)).toEqual([
      nth(atSite().crew, 0).hp,
      nth(atSite().crew, 1).hp - 1,
    ]);
    harm(crawlCtx, w, createRng('x'), 'zz', 5);
    harm(crawlCtx, w, s([6, 6]), 'b', 99);
    expect(nth(w.crew, 1).hp).toBe(1);
    expect(w.frail).toEqual([{ id: 'b', tried: false }]);
    harm(crawlCtx, w, s([]), 'b', 99);
    expect(w.crew.map((o) => o.id)).toEqual(['a']);
    harm(crawlCtx, w, s([]), 'a', 99);
    expect(w.over).toBe(true);
    const n = atSite([lead({ skills: {} }), operator('b', { skills: {} })]);
    harm(crawlCtx, n, s([]), 'b', 99);
    expect(n.crew).toHaveLength(1);
    const k = atSite([
      operator('m', { skills: { heal: 0 } }),
      operator('n', { skills: { heal: 1 } }),
      operator('b', { skills: {} }),
    ]);
    harm(crawlCtx, k, s([1, 1]), 'b', 99);
    expect(k.crew.map((o) => o.id)).toEqual(['m', 'n']);
  });
});
