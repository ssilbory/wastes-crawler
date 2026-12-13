import { describe, expect, it } from 'vitest';
import type { NetSession } from '../../src/data/schemas/cwn/index.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { nodesOf } from '../../src/game/cwn/net/graph.ts';
import { jackIn } from '../../src/game/cwn/net/session.ts';
import { hackerEffect, programEffect } from '../../src/render/net-fx.ts';
import { networkMap } from '../../src/render/net-map.ts';
import { inside, netCtx } from '../game/cwn/net/helpers.ts';

function setup() {
  const ctx = netCtx();
  const w = inside(ctx);
  const h = here(ctx, w);
  h.crawl.at = { x: 0, y: 1 };
  expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
  const state = h.state.net;
  const session = w.net as NetSession;
  const map = () => networkMap(nodesOf(ctx, h, 0), state, session);
  return { map, state, safe: session.node };
}

const before = { botches: 0, damage: 0 };

describe('cyberspace feedback', () => {
  it('bursts only when a closed barrier opens, independent of the device lock', () => {
    const { map, state, safe } = setup();
    const nodes = map();
    const effect = (subject: string) =>
      programEffect(nodes, safe, subject, before, state, 'result');
    state.devices[safe] = { state: 'unlocked' };
    expect(effect('door').kind).toBe('run');
    expect(effect('barrier').kind).toBe('run');
    state.devices['barrier:' + safe] = { state: 'unlocked' };
    expect(effect('barrier').kind).toBe('breach');
    expect(programEffect(map(), safe, 'barrier', before, state, 'open').kind).toBe('run');
    state.botches++;
    expect(effect('barrier').kind).toBe('miss');
  });

  it('uses the server for datafiles and detects the core alarm without a botch', () => {
    const { map, state, safe } = setup();
    const nodes = map().map((n) => (n.key === safe ? { ...n, kind: 'core' as const } : n));
    const effect = (subject: string) =>
      programEffect(nodes, safe, subject, before, state, 'result');
    expect(programEffect(map(), safe, 'datafile', before, state, 'result')).toMatchObject({
      kind: 'run',
      node: 'server',
    });
    expect(effect('machine').kind).toBe('miss');
    state.devices[safe] = { state: 'sabotaged' };
    expect(effect('machine').kind).toBe('run');
  });

  it('shows the damage from this program even after the target disappears', () => {
    const { map, state } = setup();
    const effect = (damage: number) =>
      programEffect(map(), 'demon-0', 'avatar', { ...before, damage }, state, 'result');
    expect(effect(0).kind).toBe('miss');
    state.damage['demon-0'] = 7;
    state.fragged['demon-0'] = 60;
    expect(effect(2)).toMatchObject({ defender: 'demon-0', kind: 'hit', damage: 5 });
  });

  it('reports each loss once and skips unharmed hackers', () => {
    expect(hackerEffect('server', 0, 0)).toBeNull();
    expect(hackerEffect('server', 2, 0)).toMatchObject({ kind: 'shield', message: 'Shielding −2' });
    expect(hackerEffect('server', 0, 3)?.message).toBe('HP −3');
    expect(hackerEffect('server', 2, 3)?.message).toBe('Shielding −2 · HP −3');
  });
});
