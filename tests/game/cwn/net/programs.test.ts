import { describe, expect, it } from 'vitest';
import { lootCache } from '../../../../src/game/cwn/crawl/act.ts';
import { beginCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { copyFile, moveNode, terminate } from '../../../../src/game/cwn/net/actions.ts';
import { deviceQuiet, sealedLevel } from '../../../../src/game/cwn/net/effects.ts';
import { runProgram } from '../../../../src/game/cwn/net/programs.ts';
import { jackIn } from '../../../../src/game/cwn/net/session.ts';
import { operatorSheet } from '../../../../src/game/cwn/sheet.ts';
import { nth } from '../combat/helpers.ts';
import { lead, testSite } from '../crawl/helpers.ts';
import { hacker, inside, LOADED, netCtx, s } from './helpers.ts';

const ctx = netCtx();
/** Jacked in at the terminal, in the server node. */
const atServer = (c = ctx, h = hacker()) => {
  const w = inside(c, [h, lead()]);
  stepCrew(c, w, s(), 'forward');
  stepCrew(c, w, s(), 'forward');
  jackIn(c, w, 'h', { wireless: null, remote: false });
  return w;
};
const net = (w: ReturnType<typeof atServer>) => w.net as NonNullable<typeof w.net>;
const run = (
  w: ReturnType<typeof atServer>,
  verb: string,
  subject: string,
  target: string,
  faces: number[] = [],
) => runProgram(ctx, w, s(faces), verb, subject, target, 'main');
const fresh = (w: ReturnType<typeof atServer>) => {
  net(w).main = false;
  net(w).move = false;
};

describe('running programs (CWN 4.2.1, 4.3)', () => {
  it('needs a session, the hacker awake, an action, the programs loaded, and a fit', () => {
    const w = atServer();
    expect(runProgram(ctx, { ...w, net: null }, s(), 'stun', 'avatar', 'demon-0', 'main')).toBe(
      'no one is jacked in',
    );
    expect(runProgram(ctx, w, s(), 'stun', 'avatar', 'demon-0', 'free')).toBe(
      'no free cyberspace action left',
    );
    expect(run(w, 'blind', 'camera', 'x')).toBe('load the Verb and the Subject first');
    expect(run(w, 'unlock', 'avatar', 'demon-0')).toBe("Unlock can't act on Avatar");
    expect(run(w, 'kill', 'avatar', 'demon-0')).toBe('load the Verb and the Subject first');
    expect(run(w, 'stun', 'avatar', 'nope')).toBe('no such defender here');
    expect(run(w, 'lock', 'datafile', 'server')).toBe('that does nothing here');
    expect(run(w, 'unlock', 'door', 'door:0:2,0:e')).toBe('run it from inside that device’s node');
    net(w).outUntil = 99;
    expect(run(w, 'stun', 'avatar', 'demon-0')).toBe('the hacker is out cold');
    net(w).outUntil = null;
    net(w).main = true;
    expect(run(w, 'stun', 'avatar', 'demon-0')).toBe('the Main action is spent');
  });

  it('checks each Subject against its node, and what each Verb can do there', () => {
    const k = hacker({
      loaded: [...LOADED.filter((x) => x !== 'glitch' && x !== 'hijack'), 'barrier', 'kill'],
    });
    const w = atServer(ctx, k);
    expect(run(w, 'kill', 'avatar', 'demon-0')).toBe('Kill Avatar does nothing to Demons');
    expect(run(w, 'unlock', 'barrier', 'server')).toBe('that does nothing here');
    expect(run(w, 'deactivate', 'barrier', '0:0,1:safe')).toBe("Deactivate can't act on Barrier");
    expect(run(w, 'unlock', 'barrier', 'door:0:2,0:e')).toBe('no barrier there');
    net(w).node = 'door:0:2,0:e';
    expect(run(w, 'stun', 'avatar', 'demon-0')).toBe('the defenders are in the server node');
    expect(run(w, 'decrypt', 'datafile', 'server')).toBe('datafiles are on the server');
    expect(run(w, 'unlock', 'barrier', '0:0,1:safe')).toBe('barriers are run from the server');
    expect(run(w, 'unlock', 'camera', 'door:0:2,0:e')).toBe("Camera doesn't fit a door");
    expect(run(w, 'deactivate', 'door', 'door:0:2,0:e')).toBe('that does nothing here');
  });

  it('spends Access and CPU', () => {
    const w = atServer();
    w.access = { h: 0 };
    net(w).node = '0:2,1:camera';
    expect(run(w, 'deactivate', 'camera', '0:2,1:camera')).toBe('not enough Access');
    net(w).running = [1, 2, 3, 4].map(() => ({
      verb: 'blind',
      subject: 'camera',
      node: 'x',
      until: null,
    }));
    expect(run(w, 'glitch', 'camera', '0:2,1:camera')).toBe('no free CPU: terminate a program');
    expect(terminate(w, 9)).toBe('no such program running');
    expect(terminate(w, 0)).toBeNull();
    expect(net(w).running).toHaveLength(3);
  });

  it('analyzes the level, decrypts and copies paydata, and seals the level', () => {
    const w = atServer(
      ctx,
      hacker({ loaded: ['analyze', 'decrypt', 'lock', 'datafile', 'barrier'] }),
    );
    expect(run(w, 'analyze', 'datafile', 'server')).toBeNull();
    expect((w.crawl as NonNullable<typeof w.crawl>).seen['0']).toHaveLength(8);
    expect(here(ctx, w).state.spotted).toContain('0:1,1:trap');
    expect(here(ctx, w).state.net.analyzed).toEqual([0]);
    expect(copyFile(ctx, w)).toBe('decrypt a datafile first');
    fresh(w);
    expect(run(w, 'decrypt', 'datafile', 'server')).toBeNull();
    expect(copyFile(ctx, w)).toBeNull();
    expect(w.stash.paydata).toEqual([{ site: 'test-site', value: 1000, holder: 'h' }]);
    fresh(w);
    expect(copyFile(ctx, w)).toBe('no datafiles left');
    fresh(w);
    expect(run(w, 'lock', 'barrier', 'server')).toBeNull();
    expect(sealedLevel(w, 'test-site', 0)).toBe(true);
    expect(net(w).log.at(-1)).toBe('The level is sealed: nothing wanders in.');
  });

  it('maps no solid rock on analyzing a level', () => {
    const top = nth(testSite.levels, 0);
    // A column of sealed squares on the level's right.
    const rows = ['+-+-+-+-+-+', '|<    l | |', '+ + + + +-+', '|     |>| |', '+-+-+-+-+-+'];
    const site = { ...testSite, levels: [{ ...top, rows }, nth(testSite.levels, 1)] };
    const rocky = { ...ctx, crawl: { ...ctx.crawl, sites: [site] } };
    const w = atServer(rocky);
    expect(runProgram(rocky, w, s(), 'analyze', 'datafile', 'server', 'main')).toBeNull();
    const seen = (w.crawl as NonNullable<typeof w.crawl>).seen['0'] as string[];
    expect([...seen].sort()).toEqual(['0,0', '0,1', '1,0', '1,1', '2,0', '2,1', '3,0', '3,1']);
  });

  it('opens a barrier, moves past it, and unlocks a safe for looting', () => {
    const w = atServer(
      ctx,
      hacker({ loaded: [...LOADED.filter((x) => x !== 'hijack'), 'barrier'] }),
    );
    expect(moveNode(ctx, w, s(), '0:0,1:safe')).toBe('a barrier blocks the way');
    expect(run(w, 'unlock', 'barrier', '0:0,1:safe')).toBeNull();
    expect(moveNode(ctx, w, s(), '0:0,1:safe')).toBeNull();
    expect(net(w).node).toBe('0:0,1:safe');
    fresh(w);
    expect(run(w, 'unlock', 'door', '0:0,1:safe')).toBeNull();
    (w.crawl as NonNullable<typeof w.crawl>).at = { x: 0, y: 1 };
    w.net = null;
    expect(lootCache(ctx, w, s())).toBeNull();
    expect(w.stash.scrap).toBe(5);
  });

  it('unlocks and locks doors, sealing a level once every door is locked', () => {
    const w = atServer();
    expect(moveNode(ctx, w, s(), 'door:0:2,0:e')).toBeNull();
    expect(run(w, 'unlock', 'door', 'door:0:2,0:e')).toBeNull();
    expect(here(ctx, w).state.unlocked).toEqual(['0:2,0:e']);
    fresh(w);
    expect(run(w, 'lock', 'door', 'door:0:2,0:e')).toBeNull();
    expect(here(ctx, w).state.unlocked).toEqual([]);
    expect(sealedLevel(w, 'test-site', 0)).toBe(true);
    fresh(w);
    run(w, 'unlock', 'door', 'door:0:2,0:e');
    expect(sealedLevel(w, 'test-site', 0)).toBe(false);
    expect(moveNode(ctx, w, s(), '0:2,1:camera')).toBe('no connection there');
  });

  it('turns cameras off or holds them, and Glitch runs out', () => {
    const w = atServer();
    moveNode(ctx, w, s(), '0:2,1:camera');
    expect(run(w, 'glitch', 'camera', '0:2,1:camera')).toBeNull();
    expect(net(w).running).toEqual([
      { verb: 'glitch', subject: 'camera', node: '0:2,1:camera', until: 5 },
    ]);
    expect(deviceQuiet(w, 'test-site', '0:2,1:camera')).toBe(true);
    fresh(w);
    expect(run(w, 'deactivate', 'camera', '0:2,1:camera')).toBeNull();
    expect(here(ctx, w).state.net.devices['0:2,1:camera']).toEqual({ state: 'off' });
  });

  it('botches on a failed check; two botches are an alert, two alerts send guards', () => {
    const w = atServer();
    moveNode(ctx, w, s(), '0:2,1:camera');
    for (let i = 0; i < 4; i++) {
      fresh(w);
      expect(run(w, 'deactivate', 'camera', '0:2,1:camera', [1, 1, 1])).toBeNull();
    }
    expect(here(ctx, w).state.net).toMatchObject({ botches: 4, alertSteps: 2 });
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    expect(crawl.alerted).toBe(true);
    expect(crawl.fight?.foes?.id).toBe('unaffiliated-street-thug');
    expect(w.log).toContain('The network raises the alarm. Guards are coming.');
  });

  it('stuns Demons until they’re fragged, and fights watchdogs opposed', () => {
    const w = atServer();
    expect(run(w, 'stun', 'avatar', 'demon-0', [1, 1])).toBeNull();
    expect(net(w).log.at(-1)).toBe('Stun Avatar misses the Tripwire.');
    fresh(w);
    expect(run(w, 'stun', 'avatar', 'demon-0')).toBeNull();
    expect(here(ctx, w).state.net.fragged).toEqual({ 'demon-0': 60 + 2 });
    expect(net(w).log.at(-1)).toBe("Stun Avatar hits the Tripwire for 20: it's fragged.");
    const dogCtx = netCtx({ demons: [], watchdog: { watchdog: 'talented-pro', lines: ['stun'] } });
    const d = atServer(
      dogCtx,
      hacker({ edges: ['hacker', 'on-target'], loaded: [...LOADED, 'kill'] }),
    );
    expect(runProgram(dogCtx, d, s([1, 1, 6, 6]), 'stun', 'avatar', 'watchdog', 'free')).toBeNull();
    expect(net(d).log.at(-1)).toBe('Stun Avatar misses the Talented Pro (watchdog).');
    // 2.3.4: a tie goes to the hacker.
    const sheet = operatorSheet(dogCtx.data, dogCtx.rules, nth(d.crew, 0));
    const tie = 3 + 3 + 3 - (sheet.modifiers.int + 2 + 1);
    const first = Math.min(6, tie - 1);
    fresh(d);
    expect(
      runProgram(
        dogCtx,
        d,
        s([first, tie - first, 3, 3, 1, 1]),
        'stun',
        'avatar',
        'watchdog',
        'main',
      ),
    ).toBeNull();
    expect(net(d).log.at(-1)).toBe('Stun Avatar hits the Talented Pro (watchdog) for 2.');
    fresh(d);
    here(dogCtx, d).state.net.damage = {};
    // Kill's Trauma Die: 5 misses the Trauma Target of 6; 6 makes it x3.
    expect(
      runProgram(dogCtx, d, s([6, 6, 1, 1, 1, 1, 5]), 'kill', 'avatar', 'watchdog', 'main'),
    ).toBeNull();
    expect(net(d).log.at(-1)).toBe('Kill Avatar hits the Talented Pro (watchdog) for 2.');
    fresh(d);
    expect(
      runProgram(dogCtx, d, s([6, 6, 1, 1, 1, 1, 6]), 'kill', 'avatar', 'watchdog', 'main'),
    ).toBeNull();
    expect(net(d).log.at(-1)).toBe(
      'Kill Avatar hits the Talented Pro (watchdog), a Traumatic Hit, for 6.',
    );
  });
});

describe('fights while a hacker is jacked in', () => {
  it('jacks a hacker with the crew out; leaves one left behind out of it; held sentries join', () => {
    const w = atServer();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const b = beginCrawlFight(ctx, w, s());
    expect(w.net).toBeNull();
    expect(b.combatants.some((c) => c.id === 'h')).toBe(true);
    const left = atServer();
    const lc = left.crawl as NonNullable<typeof left.crawl>;
    lc.hacker = { id: 'h', level: 1, at: { x: 0, y: 0 } };
    lc.level = 1;
    net(left).running = [{ verb: 'hijack', subject: 'turret', node: '1:1,0:sentry', until: null }];
    lc.fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    const held = beginCrawlFight(ctx, left, s());
    expect(left.net).not.toBeNull();
    expect(held.combatants.some((c) => c.id === 'h')).toBe(false);
    expect(held.combatants.find((c) => c.id === 'held-1:1,0:sentry')?.side).toBe('party');
  });
});
