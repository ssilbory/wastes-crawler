import { describe, expect, it } from 'vitest';
import type { NetSession } from '../../src/data/schemas/cwn/index.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { nodesOf, type NetNode } from '../../src/game/cwn/net/graph.ts';
import { jackIn } from '../../src/game/cwn/net/session.ts';
import { networkMap } from '../../src/render/net-map.ts';
import { NET_ICONS } from '../../src/render/net-icons.ts';
import { inside, netCtx } from '../game/cwn/net/helpers.ts';

function setup() {
  const ctx = netCtx();
  const w = inside(ctx);
  const h = here(ctx, w);
  h.crawl.at = { x: 0, y: 1 };
  expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
  return { nodes: nodesOf(ctx, h, 0), state: h.state.net, session: w.net as NetSession };
}

describe('network map', () => {
  it('keeps the server central and each link attached to a distinct terminal', () => {
    const { nodes, state, session } = setup();
    const map = networkMap(nodes, state, session);
    expect(map.map(({ kind, x, y, location }) => [kind, x, y, location])).toEqual([
      ['server', 50, 50, ''],
      ['safe', 15, 25, '0,1'],
      ['camera', 85, 50, '2,1'],
      ['door', 15, 75, '2,0e'],
    ]);
    expect(map[0]?.trace).toBe('');
    expect(
      map.slice(1).every((n) => n.trace.startsWith(`M${n.x} ${n.y}`) && n.trace.endsWith('H50')),
    ).toBe(true);
    expect(map.filter((n) => n.here).map((n) => n.key)).toEqual([session.node]);
    expect(map[1]?.barrierState).toBe('closed');
    expect(map[2]?.barrierState).toBeNull();
  });

  it('tracks the avatar, barrier and program states separately from the device lock', () => {
    const { nodes, state, session } = setup();
    const safe = session.node;
    state.devices[safe] = { state: 'locked' };
    state.devices['barrier:' + safe] = { state: 'unlocked' };
    session.node = 'server';
    session.running.push({ verb: 'blind', subject: 'camera', node: '0:2,1:camera', until: null });
    const map = networkMap(nodes, state, session);
    expect(map[0]?.here).toBe(true);
    expect(map[1]).toMatchObject({ here: false, barrierState: 'open', status: 'locked' });
    expect(map[2]?.status).toBe('blind');
  });

  it('keeps an isolated server and spreads a crowded level across both banks', () => {
    const { nodes, state, session } = setup();
    const server = nodes[0] as NetNode;
    expect(networkMap([server], state, session)).toEqual([
      expect.objectContaining({ x: 50, y: 50, trace: '' }),
    ]);
    const bank = Array.from({ length: 9 }, (_, i): NetNode => ({
      ...server,
      key: 'device' + i,
      kind: 'core',
      at: null,
    }));
    const map = networkMap([...bank, server], state, session);
    expect(new Set(map.map((n) => n.x + ',' + n.y)).size).toBe(10);
    expect(map.every((n) => n.location === '' && n.y >= 10 && n.y <= 90)).toBe(true);
    expect(Object.keys(NET_ICONS).sort()).toEqual([
      'camera',
      'core',
      'door',
      'safe',
      'sentry',
      'server',
    ]);
  });
});
