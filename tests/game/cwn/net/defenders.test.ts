import { describe, expect, it } from 'vitest';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { placeOf } from '../../../../src/game/cwn/jobs/content.ts';
import { jobPlace } from '../../../../src/game/cwn/jobs/progress.ts';
import { copyFile, moveNode } from '../../../../src/game/cwn/net/actions.ts';
import { endRound, waitOut } from '../../../../src/game/cwn/net/defenders.ts';
import { jackIn } from '../../../../src/game/cwn/net/session.ts';
import { buyRemoteLink, sellPaydata } from '../../../../src/game/cwn/wastes/paydata.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { lead } from '../crawl/helpers.ts';
import { withJob } from '../jobs/helpers.ts';
import { operator } from '../wastes/helpers.ts';
import { townCtx } from '../wastes/town.ts';
import { hacker, inside, netCtx, s } from './helpers.ts';

const ctx = netCtx();
const atServer = (c = ctx, ops = [hacker(), lead()]) => {
  const w = inside(c, ops);
  stepCrew(c, w, s(), 'forward');
  stepCrew(c, w, s(), 'forward');
  jackIn(c, w, 'h', { wireless: null, remote: false });
  return w;
};
const net = (w: ReturnType<typeof atServer>) => w.net as NonNullable<typeof w.net>;

describe('defenders and rounds (CWN 4.1.5, 4.2.3, 4.4)', () => {
  it('alerts the network first, then stuns, through Shielding first', () => {
    const w = atServer();
    expect(endRound(ctx, w, s())).toBeNull();
    expect(here(ctx, w).state.net.alertSteps).toBe(1);
    expect(net(w)).toMatchObject({ round: 2, main: false, move: false, free: false });
    endRound(ctx, w, s());
    expect((w.crawl as NonNullable<typeof w.crawl>).alerted).toBe(true);
    (w.crawl as NonNullable<typeof w.crawl>).fight = null;
    endRound(ctx, w, s([6, 6, 1, 1]));
    expect(net(w).shield).toBe(0);
    expect(net(w).log.at(-1)).toBe('The Tripwire stuns h: 0 to hit points.');
    endRound(ctx, w, s([1, 1, 6, 6]));
    expect(net(w).log.at(-1)).toBe("The Tripwire's Stun misses.");
    expect(endRound(ctx, { ...w, net: null }, s())).toBe('no one is jacked in');
  });

  it('knocks a hacker out; they wake on 1 HP, jacked out, ten minutes on', () => {
    const w = atServer();
    here(ctx, w).state.net.alertSteps = 2;
    net(w).shield = 0;
    w.crew = w.crew.map((o) => (o.id === 'h' ? { ...o, hp: 1 } : o));
    endRound(ctx, w, s([6, 6, 1, 1]));
    expect(net(w).outUntil).toBe(12);
    expect(w.log).toContain('h is knocked out in the net.');
    expect(waitOut(ctx, { ...w, net: null }, s())).toBe('the hacker isn’t out');
    expect(waitOut(ctx, w, s())).toBeNull();
    expect(w.net).toBeNull();
    expect(nth(w.crew, 0).hp).toBe(1);
    expect(w.log).toContain('h comes to on 1 HP.');
    expect((w.crawl as NonNullable<typeof w.crawl>).minutes).toBe(12);
  });

  it('kills a hacker out cold where a Demon is told to', () => {
    const killer = netCtx({ demons: [{ demon: 'mastiff', lines: ['kill-unconscious'] }] });
    const w = atServer(killer, [hacker()]);
    net(w).outUntil = 99;
    endRound(killer, w, s());
    expect([w.crew, w.over, w.net]).toEqual([[], true, null]);
    expect(w.log).toContain('The Mastiff runs Kill Avatar on h, helpless in the net. h is dead.');
    const two = atServer(killer);
    net(two).outUntil = 99;
    endRound(killer, two, s());
    expect(two.crew.map((o) => o.id)).toEqual(['a']);
  });

  it('reboots fragged Demons, and leaves the hacker alone away from the server', () => {
    const w = atServer();
    here(ctx, w).state.net.fragged = { 'demon-0': 2, other: 99 };
    here(ctx, w).state.net.damage = { 'demon-0': 3 };
    endRound(ctx, w, s());
    expect(here(ctx, w).state.net).toMatchObject({ fragged: { other: 99 }, damage: {} });
    moveNode(ctx, w, s([1, 1, 6, 6]), 'door:0:2,0:e');
    expect(net(w).log.at(-2)).toBe("The Tripwire's Stun misses.");
    const steps = here(ctx, w).state.net.alertSteps;
    endRound(ctx, w, s());
    expect(here(ctx, w).state.net.alertSteps).toBe(steps);
    for (let i = 0; i < 10; i++) endRound(ctx, w, s());
    expect((w.crawl as NonNullable<typeof w.crawl>).minutes).toBe(3);
  });

  it('charts the buyer a job names as their datafile is copied', () => {
    const c = withJob({
      objectives: [{ kind: 'fetch', site: 'test-site', item: null, text: 'x', back: 'y' }],
    });
    const plain = netCtx({ paydata: { files: 1, value: 500, encrypted: false } });
    const givers = c.jobs.givers.map((g) => (g.id === 'imani-cole' ? { ...g, site: 'gate' } : g));
    const sent = { ...plain, jobs: { ...c.jobs, givers } };
    const w = atServer(sent, [hacker({ loaded: ['stun'] }), lead()]);
    w.quests = { 'odd-job': { status: 'active', step: 0, acceptedDay: 1 } };
    const { map, site } = placeOf(sent.content, 'gate');
    w.explored = {};
    expect(copyFile(sent, w)).toBeNull();
    expect(jobPlace(sent, w, 'odd-job')?.site.id).toBe('gate');
    expect(w.explored[map.id]).toContain(`${site.col},${site.row}`);
  });

  it('moves nodes along connections, not wireless; copies only into free Memory', () => {
    const w = atServer();
    net(w).move = true;
    expect(moveNode(ctx, w, s(), 'door:0:2,0:e')).toBe('the Move action is spent');
    net(w).move = false;
    expect(moveNode(ctx, w, s(), 'server')).toBe('no connection there');
    net(w).via = 'wireless';
    expect(moveNode(ctx, w, s(), 'door:0:2,0:e')).toBe('a wireless link can’t move nodes');
    net(w).via = 'cable';
    net(w).outUntil = 99;
    expect(copyFile(ctx, w)).toBe('the hacker is out cold');
    net(w).outUntil = null;
    net(w).node = 'door:0:2,0:e';
    expect(copyFile(ctx, w)).toBe('datafiles are on the server');
    net(w).node = 'server';
    const plain = netCtx({ paydata: { files: 2, value: 500, encrypted: false } });
    const p = atServer(plain, [hacker({ loaded: ['stun'] }), lead()]);
    expect(copyFile(plain, p)).toBeNull();
    net(p).move = false;
    p.stash.paydata = Array.from({ length: 12 }, () => ({ site: 'x', value: 1, holder: 'h' }));
    expect(copyFile(plain, p)).toBe('the deck’s Memory is full');
    const fight = atServer();
    moveNode(ctx, fight, s([6, 6, 1, 1]), 'door:0:2,0:e');
    expect(net(fight).node).toBe('door:0:2,0:e');
  });

  it('stops a move when the parting shot knocks the hacker out', () => {
    const w = atServer();
    net(w).shield = 0;
    w.crew = w.crew.map((o) => (o.id === 'h' ? { ...o, hp: 1 } : o));
    expect(moveNode(ctx, w, s([6, 6, 1, 1]), 'door:0:2,0:e')).toBeNull();
    expect(net(w).node).toBe('server');
  });
});

describe('paydata and remote links (Sam’s calls)', () => {
  const town = () => {
    const w = newWastesWorld(townCtx, [operator('a', { cash: 0 })], createRng('p'));
    w.position = { col: 3, row: 1 };
    w.stash.paydata = [
      { site: 'x', value: 1000, holder: 'a' },
      { site: 'x', value: 2000, holder: 'gone' },
    ];
    return w;
  };

  it('sells at half for bullets or scrap at a trade post, in full for credits at a gate', () => {
    const w = town();
    expect(sellPaydata(townCtx, w, 9, 'scrap')).toBe('no such paydata');
    expect(sellPaydata(townCtx, w, 0, 'credits')).toBe('credits are only paid at a city gate');
    expect(sellPaydata(townCtx, w, 0, 'scrap')).toBeNull();
    expect([w.stash.scrap, w.stash.paydata.length]).toEqual([50, 1]);
    w.position = { col: 1, row: 1 };
    expect(sellPaydata(townCtx, w, 0, 'bullets')).toBe('paydata is sold at trade posts');
    expect(sellPaydata(townCtx, w, 0, 'credits')).toBeNull();
    expect(nth(w.crew, 0).cash).toBe(2000);
    w.stash.paydata = [{ site: 'x', value: 300, holder: 'a' }];
    expect(sellPaydata(townCtx, w, 0, 'credits')).toBeNull();
    expect(nth(w.crew, 0).cash).toBe(2300);
    w.over = true;
    expect(sellPaydata(townCtx, w, 0, 'scrap')).toBe('the game is over');
  });

  it('sells remote link kits at a codesmith', () => {
    const w = town();
    expect(buyRemoteLink(townCtx, w, 'scrap')).toBe("that's 150 scrap, and the rig holds 0");
    w.stash.scrap = 200;
    expect(buyRemoteLink(townCtx, w, 'scrap')).toBeNull();
    expect([w.stash.remoteLinks, w.stash.scrap]).toEqual([1, 50]);
    w.position = { col: 2, row: 1 };
    expect(buyRemoteLink(townCtx, w, 'scrap')).toBe('there’s no codesmith here');
    w.over = true;
    expect(buyRemoteLink(townCtx, w, 'scrap')).toBe('the game is over');
  });
});
