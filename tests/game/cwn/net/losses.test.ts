import { describe, expect, it } from 'vitest';
import type { CrawlFeature, CrawlSite } from '../../../../src/data/schemas/cwn/index.ts';
import { workLock } from '../../../../src/game/cwn/crawl/act.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { stepCrew, takeStairs } from '../../../../src/game/cwn/crawl/walk.ts';
import { endRound } from '../../../../src/game/cwn/net/defenders.ts';
import { jackIn, jackOut, pickUpLink } from '../../../../src/game/cwn/net/session.ts';
import { afterLoss, loseOperator } from '../../../../src/game/cwn/wastes/losses.ts';
import { lead } from '../crawl/helpers.ts';
import { hacker, inside, netCtx, s } from './helpers.ts';

const ctx = netCtx();
const crawl = (w: ReturnType<typeof inside>) => w.crawl as NonNullable<typeof w.crawl>;
/** Jacked in at the terminal, then the crew steps back a square, leaving the hacker there. */
const leftBehind = (c = ctx, ops = [hacker(), lead()]) => {
  const w = inside(c, ops);
  stepCrew(c, w, s(), 'forward');
  stepCrew(c, w, s(), 'forward');
  jackIn(c, w, 'h', { wireless: null, remote: false });
  stepCrew(c, w, s(), 'back');
  return w;
};

describe('an operator lost (Sam’s calls: Networks, Left behind; CWN 6.2.3)', () => {
  it('clears everything kept for them, spirits too', () => {
    const w = leftBehind();
    w.infected = ['h', 'a'];
    w.frail = [{ id: 'h', tried: false }];
    w.levelUps = { h: { level: 1, maxHp: 6 }, a: { level: 1, maxHp: 7 } };
    w.strain = { h: 2, a: 1 };
    w.access = { h: 3 };
    w.effort = { h: 1 };
    w.summonEffort = { h: 1 };
    const care = { due: 30, malfunction: null };
    w.cyberCare = { 'h:dermal-armor': care, 'hx:dermal-armor': care, 'a:dermal-armor': care };
    w.spellUses = { 'h:pierce': 2, 'a:pierce': 1 };
    const spirit = { summoner: 'h', design: {}, cost: 1, hp: 1, called: true };
    w.spirits = [{ ...spirit, id: 's1' } as (typeof w.spirits)[number]];
    w.dronesFlown = ['h:0', 'hx:0', 'a:1'];
    w.stash.grimoires = [{ uid: 'g1', spell: 'pierce', studied: { h: 2, a: 1 } }];
    w.stash.paydata = [
      { site: 'x', value: 1, holder: 'h' },
      { site: 'x', value: 2, holder: 'a' },
    ];
    const item = { item: 'x', identified: true, charges: null };
    w.stash.magic = [
      { ...item, uid: 'm1', linked: 'h' },
      { ...item, uid: 'm2', linked: 'a' },
      { ...item, uid: 'm3', linked: null },
    ];
    loseOperator(w, 'h');
    expect(w.stash.magic.map((m) => m.linked)).toEqual([null, 'a', null]);
    expect(w.levelUps).toEqual({ a: { level: 1, maxHp: 7 } });
    expect([w.dronesFlown, w.stash.grimoires[0]?.studied, w.stash.paydata]).toEqual([
      ['hx:0', 'a:1'],
      { a: 1 },
      [
        { site: 'x', value: 1 },
        { site: 'x', value: 2, holder: 'a' },
      ],
    ]);
    expect([w.crew.map((o) => o.id), w.infected, w.frail, w.strain]).toEqual([
      ['a'],
      ['a'],
      [],
      { a: 1 },
    ]);
    expect([w.access, w.effort, w.summonEffort, w.spirits, w.net, crawl(w).hacker]).toEqual([
      {},
      {},
      {},
      [],
      null,
      null,
    ]);
    expect([Object.keys(w.cyberCare), w.spellUses]).toEqual([
      ['hx:dermal-armor', 'a:dermal-armor'],
      { 'a:pierce': 1 },
    ]);
    loseOperator(w, 'nobody');
    expect(afterLoss(w)).toBe(false);
    loseOperator(w, 'a');
    expect([afterLoss(w), w.over, w.crawl]).toEqual([true, true, null]);
  });

  it('lets the crew walk back after Kill Avatar takes a hacker left behind', () => {
    const killer = netCtx({ demons: [{ demon: 'mastiff', lines: ['kill-unconscious'] }] });
    const w = leftBehind(killer);
    w.infected = ['h'];
    (w.net as NonNullable<typeof w.net>).outUntil = 99;
    endRound(killer, w, s());
    expect([w.net, crawl(w).hacker, w.infected, w.over]).toEqual([null, null, [], false]);
    expect(stepCrew(killer, w, s(), 'forward')).toBeNull();
    expect(jackOut(w)).toBe('no one is jacked in');
  });

  it('springs traps on the walkers, not on a hacker left behind', () => {
    const w = leftBehind(ctx, [hacker({ skills: { notice: 4 } }), lead({ skills: {} })]);
    // The lead's untrained Notice misses (3 + 3 - 1), the Evasion save halves 3d4 of 2s.
    expect(stepCrew(ctx, w, s([3, 3, 20, 2, 2, 2]), 'right')).toBeNull();
    expect(w.log).toContain(
      'A tripwire shotgun goes off on a, who dodges the worst of it: 3 damage.',
    );
  });

  it('works locks with the walkers’ skills and tools only', () => {
    const picker = hacker({ skills: { sneak: 4 } });
    const w = leftBehind(ctx, [
      {
        ...picker,
        inventory: [...picker.inventory, { kind: 'gear', id: 'lockpicks', quantity: 1 }],
      },
      lead(),
    ]);
    stepCrew(ctx, w, s(), 'back');
    stepCrew(ctx, w, s(), 'right');
    crawl(w).fight = null;
    expect(workLock(ctx, w, s([1, 1, 1, 1]), 'pick')).toBeNull();
    expect(w.log).toContain('a works at the safe, without luck.');
  });

  it('leaves a hacker left behind as the crew when the walkers die', () => {
    const w = leftBehind(ctx, [hacker(), lead({ hp: 1, skills: {} })]);
    Object.assign(crawl(w), { alerted: false, minutes: 9 });
    // The last 1 would bring wanderers if the step's minute were spent where the hacker sits.
    expect(stepCrew(ctx, w, s([1, 1, 1, 1, 1, 1, 1]), 'right')).toBeNull();
    expect([crawl(w).fight, crawl(w).alerted, crawl(w).minutes]).toEqual([null, false, 9]);
    expect(w.crew.map((o) => o.id)).toEqual(['h']);
    expect([w.over, crawl(w).at, crawl(w).hacker, w.net?.hacker]).toEqual([
      false,
      { x: 2, y: 0 },
      null,
      'h',
    ]);
    expect(w.log.at(-1)).toBe('h is all that’s left of the crew.');
  });

  it('starts no fight where the hacker sits when a trap hands them the crawl', () => {
    const w = leftBehind(ctx, [hacker(), lead({ hp: 1, skills: {} })]);
    const site = ctx.crawl.sites.find((x) => x.id === 'test-site') as CrawlSite;
    const top = site.levels[0] as CrawlSite['levels'][number];
    const foes = top.features.find((f) => f.kind === 'foes') as CrawlFeature;
    const waiting: CrawlSite = {
      ...site,
      levels: [{ ...top, features: [...top.features, { ...foes, at: { x: 2, y: 0 } }] }],
    };
    const c = { ...ctx, crawl: { ...ctx.crawl, sites: [waiting] } };
    expect(stepCrew(c, w, s([1, 1, 1, 1, 1, 1, 1]), 'right')).toBeNull();
    expect([w.crew.map((o) => o.id), crawl(w).at, crawl(w).fight]).toEqual([
      ['h'],
      { x: 2, y: 0 },
      null,
    ]);
  });

  it('leaves a hacker left behind as the crew when the walkers die in a fight, won or lost', () => {
    for (const winner of ['party', 'enemy'] as const) {
      const w = leftBehind();
      crawl(w).fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
      const b = beginCrawlFight(ctx, w, s());
      // A held sentry gun can win the fight for a crew whose last walker lies dying.
      (b.combatants.find((c) => c.id === 'a') as (typeof b.combatants)[number]).status = 'mortal';
      b.winner = winner;
      endCrawlFight(ctx, w, b, s());
      expect([w.crew.map((o) => o.id), w.over, crawl(w).at, crawl(w).hacker]).toEqual([
        ['h'],
        false,
        { x: 2, y: 0 },
        null,
      ]);
      expect(w.log).toEqual(
        expect.arrayContaining(['a is dead.', 'h is all that’s left of the crew.']),
      );
      expect(stepCrew(ctx, w, s(), 'back')).toBe('h is jacked in: jack out first');
    }
  });

  it('loses the game with the last walker when no hacker sits a crawl fight out', () => {
    const w = inside(ctx, [lead()]);
    crawl(w).fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const b = beginCrawlFight(ctx, w, s());
    (b.combatants.find((c) => c.id === 'a') as (typeof b.combatants)[number]).status = 'mortal';
    b.winner = 'party';
    endCrawlFight(ctx, w, b, s());
    expect([w.crew, w.over, w.crawl, w.log.at(-1)]).toEqual([
      [],
      true,
      null,
      'The crew is lost in the wastes.',
    ]);
  });

  it('cuts the net when a trap kills the hacker walking with a remote link', () => {
    const w = inside(ctx, [hacker({ hp: 1, skills: {} }), lead()]);
    w.stash.remoteLinks = 1;
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    jackIn(ctx, w, 'h', { wireless: null, remote: true });
    stepCrew(ctx, w, s(), 'back');
    // Missed, no save, 3 damage, and the medic's try fails.
    stepCrew(ctx, w, s([1, 1, 1, 1, 1, 1, 1, 1]), 'right');
    expect([w.crew.map((o) => o.id), w.net]).toEqual([['a'], null]);
    expect(pickUpLink(w)).toBe('there’s no remote link here');
  });

  it('won’t walk a lone hacker away from a cable or wireless jack', () => {
    const w = inside(ctx, [hacker()]);
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    jackIn(ctx, w, 'h', { wireless: null, remote: false });
    expect(stepCrew(ctx, w, s(), 'back')).toBe('h is jacked in: jack out first');
    expect(takeStairs(ctx, w, s())).toBe('h is jacked in: jack out first');
    jackOut(w);
    expect(stepCrew(ctx, w, s(), 'back')).toBeNull();
  });
});
