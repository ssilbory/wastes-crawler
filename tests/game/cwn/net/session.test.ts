import { describe, expect, it } from 'vitest';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { leaveSite, stepCrew, takeStairs, turnCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import {
  deviceQuiet,
  hijacked,
  sealedLevel,
  unlockedDevice,
} from '../../../../src/game/cwn/net/effects.ts';
import { defendersOf, networkOf, nodesOf, netAlerted } from '../../../../src/game/cwn/net/graph.ts';
import {
  hackerPenalty,
  jackIn,
  jackOut,
  pickUpLink,
  wirelessNodes,
} from '../../../../src/game/cwn/net/session.ts';
import { nth } from '../combat/helpers.ts';
import { crawlCtx, lead } from '../crawl/helpers.ts';
import { hacker, inside, netCtx, s } from './helpers.ts';

const crawl = (w: ReturnType<typeof inside>) => w.crawl as NonNullable<typeof w.crawl>;
const ctx = netCtx();

describe('a crawl site’s network (Sam’s calls; CWN 4.1, 4.4, 4.5)', () => {
  it('has a server node and a node per camera, sentry, locked door, and safe', () => {
    const w = inside();
    const h = here(ctx, w);
    expect(nodesOf(ctx, h, 0).map((n) => [n.key, n.kind, n.barrier])).toEqual([
      ['server', 'server', false],
      ['0:0,1:safe', 'safe', true],
      ['0:2,1:camera', 'camera', false],
      ['door:0:2,0:e', 'door', false],
    ]);
    expect(nth(nodesOf(ctx, h, 0), 0).at).toEqual({ x: 2, y: 0 });
    expect(nodesOf(ctx, h, 1).map((n) => n.key)).toEqual(['server', '1:1,0:sentry']);
    expect(nth(nodesOf(ctx, h, 1), 0).at).toBeNull();
    expect(networkOf(ctx, 'the-heap')).toBeNull();
  });

  it('guards the server with Demons, and a watchdog where there is one', () => {
    const net = netCtx({ watchdog: { watchdog: 'veteran-tech', lines: ['stun'] } });
    const site = networkOf(net, 'test-site') as NonNullable<ReturnType<typeof networkOf>>;
    expect(defendersOf(net, site)).toEqual([
      {
        key: 'demon-0',
        id: 'tripwire',
        name: 'Tripwire',
        human: false,
        hp: 3,
        skill: 1,
        int: 0,
        lines: ['alert', 'stun'],
      },
      {
        key: 'watchdog',
        id: 'veteran-tech',
        name: 'Veteran Tech (watchdog)',
        human: true,
        hp: 9,
        skill: 1,
        int: 1,
        lines: ['stun'],
      },
    ]);
    expect(netAlerted({ ...here(ctx, inside()).state.net, alertSteps: 2 })).toBe(true);
  });
});

describe('jacking in (CWN 4.1.2)', () => {
  it('needs a crawl, calm, a network, a deck, and a link', () => {
    const w = inside();
    expect(jackIn(ctx, { ...w, crawl: null }, 'h', { wireless: null, remote: false })).toBe(
      'the crew isn’t in a site',
    );
    expect(jackIn(crawlCtx, w, 'h', { wireless: null, remote: false })).toBe(
      'this site has no network',
    );
    expect(jackIn(ctx, w, 'zz', { wireless: null, remote: false })).toBe(
      'they aren’t with the crew',
    );
    expect(jackIn(ctx, w, 'a', { wireless: null, remote: false })).toBe('a has no deck in use');
    const crownless = inside(ctx, [hacker({ cyber: [] }), lead()]);
    expect(jackIn(ctx, crownless, 'h', { wireless: null, remote: false })).toBe(
      'h has no Cranial Jack or VR crown',
    );
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBe(
      'there’s nothing to jack into here',
    );
    expect(jackIn(ctx, w, 'h', { wireless: 'server', remote: false })).toBe(
      'that device is out of reach',
    );
    crawl(w).fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBe('deal with the foes first');
  });

  it('cables in at a terminal (the server), a device here, or the locked door ahead', () => {
    const w = inside();
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
    expect(w.net).toMatchObject({
      node: 'server',
      via: 'cable',
      shield: 10,
      round: 1,
      jack: { level: 0, at: { x: 2, y: 0 } },
    });
    expect(w.log.at(-1)).toBe('h jacks into the network at the server.');
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBe(
      'someone is already jacked in',
    );
    jackOut(w);
    expect(jackOut(w)).toBe('no one is jacked in');
    here(ctx, w).state.done.push('0:2,0:terminal');
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
    expect(w.net?.node).toBe('door:0:2,0:e');
    jackOut(w);
    turnCrew(w, 'right');
    stepCrew(ctx, w, s(), 'forward');
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
    expect(w.net?.node).toBe('0:2,1:camera');
  });

  it('goes wireless to a device in sight, at -2, and can drop a remote link', () => {
    const w = inside();
    turnCrew(w, 'right');
    stepCrew(ctx, w, s(), 'forward');
    expect(wirelessNodes(ctx, w).map((n) => n.key)).toEqual(['0:0,1:safe', '0:2,1:camera']);
    expect(jackIn(ctx, w, 'h', { wireless: '0:2,1:camera', remote: true })).toBe(
      'a remote link needs a cable and a kit',
    );
    expect(jackIn(ctx, w, 'h', { wireless: '0:2,1:camera', remote: false })).toBeNull();
    expect(w.net?.via).toBe('wireless');
    expect(hackerPenalty(w, w.net as NonNullable<typeof w.net>, nth(w.crew, 0))).toBe(-2);
    jackOut(w);
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: true })).toBe(
      'a remote link needs a cable and a kit',
    );
    w.stash.remoteLinks = 1;
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: true })).toBeNull();
    expect([w.stash.remoteLinks, crawl(w).link, w.net?.via]).toEqual([
      0,
      { level: 0, at: { x: 0, y: 1 } },
      'remote',
    ]);
  });
});

describe('the crew walking on (Sam’s calls: left behind, remote links)', () => {
  it('leaves a cabled hacker behind, and brings them back on return', () => {
    const w = inside();
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    jackIn(ctx, w, 'h', { wireless: null, remote: false });
    stepCrew(ctx, w, s(), 'back');
    expect(crawl(w).hacker).toEqual({ id: 'h', level: 0, at: { x: 2, y: 0 } });
    expect(w.log.at(-1)).toBe('h stays behind, jacked in.');
    expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBe(
      'someone is already jacked in',
    );
    stepCrew(ctx, w, s(), 'forward');
    expect(crawl(w).hacker).toBeNull();
    expect(w.log).toContain('The crew is back with h.');
    stepCrew(ctx, w, s(), 'back');
    expect(leaveSite(ctx, w)).toBe('the way out is the first level’s stairs up');
    stepCrew(ctx, w, s(), 'back');
    expect(leaveSite(ctx, w)).toBeNull();
    expect(w.net).toBeNull();
  });

  it('walks a remote-linked hacker along, -2 a level away, and loses a link left behind', () => {
    const w = inside();
    w.stash.remoteLinks = 1;
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    jackIn(ctx, w, 'h', { wireless: null, remote: true });
    stepCrew(ctx, w, s(), 'back');
    expect(crawl(w).hacker).toBeNull();
    crawl(w).at = { x: 3, y: 1 };
    takeStairs(ctx, w, s());
    expect(hackerPenalty(w, w.net as NonNullable<typeof w.net>, nth(w.crew, 0))).toBe(-2);
    expect(pickUpLink(w)).toBe('there’s no remote link here');
    crawl(w).fight = null;
    takeStairs(ctx, w, s());
    crawl(w).at = { x: 0, y: 0 };
    expect(leaveSite(ctx, w)).toBeNull();
    expect(w.log).toContain('The remote link is left behind, and lost.');
    expect(w.stash.remoteLinks).toBe(0);
  });

  it('picks a remote link back up, cutting the hacker off', () => {
    const w = inside();
    w.stash.remoteLinks = 1;
    stepCrew(ctx, w, s(), 'forward');
    stepCrew(ctx, w, s(), 'forward');
    jackIn(ctx, w, 'h', { wireless: null, remote: true });
    expect(pickUpLink(w)).toBeNull();
    expect([w.net, crawl(w).link, w.stash.remoteLinks]).toEqual([null, null, 1]);
    expect(pickUpLink({ ...w, crawl: null })).toBe('there’s no remote link here');
  });

  it('reports what the network has done to the crawl', () => {
    const w = inside();
    const site = 'test-site';
    here(ctx, w).state.net.devices = {
      a: { state: 'off' },
      b: { state: 'sabotaged' },
      c: { state: 'unlocked' },
    };
    here(ctx, w).state.net.sealed = [0];
    expect([
      deviceQuiet(w, site, 'a'),
      deviceQuiet(w, site, 'b'),
      deviceQuiet(w, site, 'c'),
    ]).toEqual([true, true, false]);
    expect([unlockedDevice(w, site, 'c'), unlockedDevice(w, 'x', 'c')]).toEqual([true, false]);
    expect([sealedLevel(w, site, 0), sealedLevel(w, 'x', 0)]).toEqual([true, false]);
    expect(deviceQuiet(w, 'x', 'a')).toBe(false);
    w.net = {
      site,
      level: 1,
      hacker: 'h',
      node: '1:1,0:sentry',
      via: 'cable',
      jack: { level: 1, at: { x: 0, y: 0 } },
      round: 1,
      main: false,
      move: false,
      free: false,
      shield: 0,
      running: [{ verb: 'hijack', subject: 'turret', node: 'd', until: null }],
      outUntil: null,
      log: [],
    };
    expect([deviceQuiet(w, site, 'd'), hijacked(w, site, 'd'), hijacked(w, site, 'a')]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
