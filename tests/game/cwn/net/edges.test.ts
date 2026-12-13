import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadNetworks } from '../../../../src/data/cwn.ts';
import { networkProblems } from '../../../../src/data/network-check.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { moveNode } from '../../../../src/game/cwn/net/actions.ts';
import { endRound, raiseAlert } from '../../../../src/game/cwn/net/defenders.ts';
import { runProgram } from '../../../../src/game/cwn/net/programs.ts';
import { hackerPenalty, jackIn, pickUpLink } from '../../../../src/game/cwn/net/session.ts';
import { sellPaydata } from '../../../../src/game/cwn/wastes/paydata.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { lead } from '../crawl/helpers.ts';
import { operator } from '../wastes/helpers.ts';
import { townCtx } from '../wastes/town.ts';
import { hacker, inside, LOADED, netCtx, s } from './helpers.ts';

const ctx = netCtx();
const atServer = (c = ctx, ops = [hacker(), lead()]) => {
  const w = inside(c, ops);
  stepCrew(c, w, s(), 'forward');
  stepCrew(c, w, s(), 'forward');
  jackIn(c, w, 'h', { wireless: null, remote: false });
  return w;
};
const net = (w: ReturnType<typeof atServer>) => w.net as NonNullable<typeof w.net>;
const run = (
  c: typeof ctx,
  w: ReturnType<typeof atServer>,
  verb: string,
  subject: string,
  target: string,
  faces: number[] = [],
) => {
  net(w).main = false;
  return runProgram(c, w, s(faces), verb, subject, target, 'main');
};

describe('the network, at the edges', () => {
  it('turns down Verbs with no use on avatars or barriers', () => {
    const w = atServer(ctx, [
      hacker({ loaded: ['paralyze', 'avatar', 'decrypt', 'barrier'] }),
      lead(),
    ]);
    expect(run(ctx, w, 'paralyze', 'avatar', 'demon-0')).toBe('that does nothing here');
    expect(run(ctx, w, 'decrypt', 'barrier', 'server')).toBe('that does nothing here');
  });

  it('seals and analyzes once, locks barriers, and sabotages', () => {
    const w = atServer(ctx, [
      hacker({
        loaded: ['lock', 'analyze', 'barrier', 'datafile', 'sabotage', 'camera', 'blind'],
      }),
      lead(),
    ]);
    run(ctx, w, 'lock', 'barrier', 'server');
    run(ctx, w, 'lock', 'barrier', 'server');
    run(ctx, w, 'analyze', 'datafile', 'server');
    run(ctx, w, 'analyze', 'datafile', 'server');
    expect(here(ctx, w).state.net).toMatchObject({ sealed: [0], analyzed: [0] });
    expect(run(ctx, w, 'lock', 'barrier', '0:0,1:safe')).toBeNull();
    expect(net(w).log.at(-1)).toBe('The barrier is shut.');
    net(w).move = false;
    moveNode(ctx, w, s(), 'door:0:2,0:e');
    net(w).move = false;
    expect(moveNode(ctx, w, s(), 'server')).toBeNull();
    net(w).move = false;
    moveNode(ctx, w, s(), '0:2,1:camera');
    w.access = { h: 9 };
    expect(run(ctx, w, 'blind', 'camera', '0:2,1:camera')).toBeNull();
    expect(net(w).running).toEqual([
      { verb: 'blind', subject: 'camera', node: '0:2,1:camera', until: null },
    ]);
    expect(run(ctx, w, 'sabotage', 'camera', '0:2,1:camera')).toBeNull();
    expect(here(ctx, w).state.net.devices['0:2,1:camera']).toEqual({ state: 'sabotaged' });
  });

  it('runs for a hacker with no Program skill, Access, or link', () => {
    const w = atServer(ctx, [
      hacker({ skills: {}, loaded: ['glitch', 'camera', 'stun', 'avatar'] }),
      lead(),
    ]);
    w.access = {};
    expect(run(ctx, w, 'stun', 'avatar', 'demon-0')).toBeNull();
    expect(net(w).log.at(-1)).toBe("Stun Avatar hits the Tripwire for 10: it's fragged.");
    here(ctx, w).state.net.fragged = {};
    here(ctx, w).state.net.alertSteps = 2;
    endRound(ctx, w, s([1, 1, 6, 6]));
    net(w).node = '0:2,1:camera';
    expect(run(ctx, w, 'glitch', 'camera', '0:2,1:camera')).toBeNull();
    expect(net(w).running).toEqual([
      { verb: 'glitch', subject: 'camera', node: '0:2,1:camera', until: 4 },
    ]);
    net(w).running.push({ verb: 'blind', subject: 'camera', node: 'x', until: null });
    for (let i = 0; i < 5; i++) endRound(ctx, w, s());
    expect(net(w).running.map((r) => r.verb)).toEqual(['blind']);
    expect(hackerPenalty(w, net(w), { ...nth(w.crew, 0), cyber: [] })).toBe(0);
  });

  it('knocks out and kills watchdogs', () => {
    const dogCtx = netCtx({ demons: [], watchdog: { watchdog: 'veteran-tech', lines: ['stun'] } });
    const w = atServer(dogCtx, [hacker({ loaded: [...LOADED, 'kill'] }), lead()]);
    expect(run(dogCtx, w, 'stun', 'avatar', 'watchdog', [6, 6, 1, 1])).toBeNull();
    expect(net(w).log.at(-1)).toBe(
      "Stun Avatar hits the Veteran Tech (watchdog) for 20: it's out.",
    );
    here(dogCtx, w).state.net.fragged = {};
    here(dogCtx, w).state.net.damage = {};
    expect(run(dogCtx, w, 'kill', 'avatar', 'watchdog', [6, 6, 1, 1, 10, 10, 1])).toBeNull();
    expect(net(w).log.at(-1)).toBe(
      "Kill Avatar hits the Veteran Tech (watchdog) for 20: it's dead.",
    );
  });

  it('lets one defender’s stun or kill stop the next', () => {
    const two = netCtx({
      demons: [
        { demon: 'mastiff', lines: ['stun'] },
        { demon: 'siren', lines: ['stun', 'kill-unconscious'] },
      ],
    });
    const w = atServer(two);
    net(w).shield = 0;
    w.crew = w.crew.map((o) => (o.id === 'h' ? { ...o, hp: 1 } : o));
    moveNode(two, w, s([6, 6, 1, 1]), 'door:0:2,0:e');
    expect(net(w)).toMatchObject({ node: 'server' });
    const kill = netCtx({
      demons: [
        { demon: 'mastiff', lines: ['kill-unconscious'] },
        { demon: 'siren', lines: ['stun'] },
      ],
    });
    const k = atServer(kill);
    net(k).outUntil = 99;
    endRound(kill, k, s());
    expect(k.net).toBeNull();
    const quiet = netCtx({ demons: [{ demon: 'mastiff', lines: ['alert'] }] });
    const q = atServer(quiet);
    expect(moveNode(quiet, q, s(), 'door:0:2,0:e')).toBeNull();
  });

  it('raises the alarm without a new fight if foes are already coming', () => {
    const w = atServer();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    here(ctx, w).state.net.alertSteps = 1;
    raiseAlert(ctx, w, s());
    expect(crawl.fight.sentry).toBe('sentry-rifle');
  });

  it('keeps a cabled hacker jacked in when the crew picks up a link elsewhere', () => {
    const w = atServer();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.link = { level: 0, at: { ...crawl.at } };
    expect(pickUpLink(w)).toBeNull();
    expect(w.net).not.toBeNull();
  });

  it('brings a hacker left out of a fight back as they were', () => {
    const w = atServer();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.hacker = { id: 'h', level: 0, at: { x: 2, y: 0 } };
    crawl.fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const b = beginCrawlFight(ctx, w, s());
    b.winner = 'party';
    endCrawlFight(ctx, w, b, s());
    expect(w.crew.map((o) => o.id)).toEqual(['h', 'a']);
  });

  it('sets the Warden on a fight where the network hacks drones', () => {
    const c = netCtx({
      hacksDrones: true,
      watchdog: { watchdog: 'talented-pro', lines: ['stun'] },
    });
    const w = inside(c);
    (w.crawl as NonNullable<typeof w.crawl>).fight = {
      key: null,
      foes: null,
      sentry: 'sentry-rifle',
      rung: null,
      count: 1,
    };
    const dog = c.data.watchdogs.find((d) => d.id === 'talented-pro');
    expect(beginCrawlFight(c, w, s()).warden).toEqual({ skill: dog?.program, int: dog?.int });
  });

  it('pays the holder for credits, and pays bullets at a post', () => {
    const w = newWastesWorld(
      townCtx,
      [operator('a', { cash: 0 }), operator('b', { cash: 0 })],
      createRng('p'),
    );
    w.stash.paydata = [
      { site: 'x', value: 1000, holder: 'b' },
      { site: 'x', value: 1000, holder: 'a' },
    ];
    w.position = { col: 1, row: 1 };
    sellPaydata(townCtx, w, 0, 'credits');
    expect(w.crew.map((o) => o.cash)).toEqual([0, 1000]);
    w.position = { col: 3, row: 1 };
    sellPaydata(townCtx, w, 0, 'bullets');
    expect(w.stash.bullets).toBe(500);
  });
});

describe('network content', () => {
  const cwn = loadCwnSrd();
  const crawl = loadCrawl();
  const networks = loadNetworks();

  it('ships clean networks', () => {
    expect(networkProblems(cwn, crawl, networks)).toEqual([]);
  });

  it('flags networks that name what isn’t there', () => {
    const one = nth(networks.networks, 0);
    const broken = {
      ...networks,
      networks: [
        {
          ...one,
          site: 'nope',
          server: 'nope',
          demons: [{ demon: 'nope', lines: ['stun' as const] }],
          watchdog: { watchdog: 'nope', lines: ['stun' as const] },
        },
        one,
        one,
        {
          ...one,
          site: 'the-heap',
          server: 'alpha',
          demons: [1, 2, 3].map(() => ({
            demon: 'tripwire',
            lines: ['stun' as const, 'alert' as const, 'stun' as const],
          })),
        },
      ],
    };
    expect(networkProblems(cwn, crawl, broken)).toEqual([
      'networks/nope: unknown crawl site',
      'networks/nope: unknown server nope',
      'networks/nope: unknown demon nope',
      'networks/nope: unknown watchdog nope',
      `networks/${one.site}: listed twice`,
      'networks/the-heap: Alpha runs 2 Demons at most',
      'networks/the-heap: Tripwire follows 2 command lines at most',
      'networks/the-heap: Tripwire follows 2 command lines at most',
      'networks/the-heap: Tripwire follows 2 command lines at most',
    ]);
  });
});
