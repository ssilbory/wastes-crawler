// A crawl level's network (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Networks; vendor/
// cwn-srd/ 4.1.0 nodes and connections, 4.5.0 servers): a server node, linked to a node for each
// camera, sentry gun, locked door, and safe on the level, some behind barriers; and the Demons and
// watchdog guarding the server node (4.4); and the Warden core where it lies (Sam's call, 7d).
import type {
  NetCommand,
  NetDeviceKind,
  SiteNetwork,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Cell, Facing } from '../../../data/schemas/index.ts';
import { findRung } from '../wastes/setting.ts';
import type { WastesContext } from '../wastes/world.ts';
import { featureKey, lockKey, type Here } from '../crawl/levels.ts';

export const SERVER = 'server';

export interface NetNode {
  key: string;
  kind: 'server' | NetDeviceKind | 'core';
  name: string;
  /** Where it is in the crawl: a square (a door's, the square on one side). */
  at: Cell | null;
  side: Facing | null;
  /** A barrier stands on its connection to the server (4.2.4). */
  barrier: boolean;
}

export const networkOf = (ctx: WastesContext, siteId: string): SiteNetwork | null =>
  ctx.networks.networks.find((n) => n.site === siteId) ?? null;

/** The nodes of the level the crew (or the session) is on: the server and each device. */
export function nodesOf(ctx: WastesContext, h: Here, level: number): NetNode[] {
  const net = networkOf(ctx, h.site.id) as SiteNetwork;
  const lv = h.levels[level] as Here['level'];
  const barred = (kind: NetDeviceKind) => net.barriers.includes(kind);
  const terminal = lv.features.find((f) => f.kind === 'terminal');
  const nodes: NetNode[] = [
    {
      key: SERVER,
      kind: 'server',
      name: 'Server',
      at: terminal?.at ?? null,
      side: null,
      barrier: false,
    },
  ];
  for (const f of lv.features) {
    if (f.kind !== 'camera' && f.kind !== 'sentry' && f.kind !== 'safe') continue;
    nodes.push({
      key: featureKey(level, f),
      kind: f.kind,
      name: `${f.kind === 'camera' ? 'Camera' : f.kind === 'sentry' ? 'Sentry gun' : 'Safe'} at ${f.at.x},${f.at.y}`,
      at: f.at,
      side: null,
      barrier: barred(f.kind),
    });
  }
  // The Warden core, where a rung's boss is a machine core (Sam's call, 7d).
  for (const f of lv.features) {
    const rung = f.kind === 'boss' ? findRung(ctx, f.rung) : undefined;
    const core = ctx.crawl.sentries.find((s) => s.id === rung?.core);
    if (!core) continue;
    nodes.push({
      key: featureKey(level, f),
      kind: 'core',
      name: core.name,
      at: f.at,
      side: null,
      barrier: false,
    });
  }
  for (const l of lv.locks) {
    nodes.push({
      key: `door:${lockKey(level, l.at, l.side)}`,
      kind: 'door',
      name: `Door at ${l.at.x},${l.at.y} ${l.side}`,
      at: l.at,
      side: l.side,
      barrier: barred('door'),
    });
  }
  return nodes;
}

export interface Defender {
  key: string;
  /** Catalogue id, independent of the defender's slot in this network. */
  id: string;
  name: string;
  human: boolean;
  hp: number;
  /** The skill bonus for checks and damage (a Demon's skill; a watchdog's Program). */
  skill: number;
  /** A watchdog's Int modifier; Demons have none. */
  int: number;
  lines: NetCommand[];
}

/** The Demons and watchdog in the server node (4.4.1, 4.4.2). Watchdogs have 4.5 HP a die, rounded down. */
export function defendersOf(ctx: WastesContext, net: SiteNetwork): Defender[] {
  const out: Defender[] = net.demons.map((d, i) => {
    const demon = ctx.data.demons.find(
      (x) => x.id === d.demon,
    ) as WastesContext['data']['demons'][number];
    return {
      key: `demon-${i}`,
      id: demon.id,
      name: demon.name,
      human: false,
      hp: demon.hp,
      skill: demon.skill,
      int: 0,
      lines: d.lines,
    };
  });
  if (net.watchdog) {
    const dog = ctx.data.watchdogs.find(
      (x) => x.id === net.watchdog?.watchdog,
    ) as WastesContext['data']['watchdogs'][number];
    out.push({
      key: 'watchdog',
      id: dog.id,
      name: `${dog.name} (watchdog)`,
      human: true,
      hp: Math.floor(dog.hitDice * 4.5),
      skill: dog.program,
      int: dog.int,
      lines: net.watchdog.lines,
    });
  }
  return out;
}

/** Whether the network's alert has gone off (4.2.6 Alert the Network, twice). */
export const netAlerted = (state: WastesWorld['sites'][string]['net']): boolean =>
  state.alertSteps >= 2;
