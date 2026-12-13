// The server and its device links (docs/presentation-plan.md, V11a). Positions are percentages.
import type { NetSession, NetState } from '../data/schemas/cwn/index.ts';
import { SERVER, type NetNode } from '../game/cwn/net/graph.ts';

export interface MapNode extends NetNode {
  x: number;
  y: number;
  trace: string;
  location: string;
  barrierState: 'open' | 'closed' | null;
  status: string;
  here: boolean;
}

/** Alternate the two banks. Each connection has its own port on the central server. */
export function networkMap(
  nodes: readonly NetNode[],
  state: NetState,
  session: NetSession,
): MapNode[] {
  const devices = nodes.filter((n) => n.key !== SERVER).length;
  let index = 0;
  return nodes.map((node) => {
    const { key, at, side } = node;
    const here = key === session.node;
    const status = [
      state.devices[key]?.state,
      ...session.running.filter((r) => r.node === key).map((r) => r.verb),
    ]
      .filter(Boolean)
      .join(', ');
    const base = { ...node, here, status };
    if (key === SERVER)
      return { ...base, x: 50, y: 50, trace: '', location: '', barrierState: null };
    const left = index % 2 === 0;
    const rows = left ? Math.ceil(devices / 2) : Math.floor(devices / 2);
    const y = ((Math.floor(index / 2) + 0.5) * 100) / rows;
    index++;
    const x = left ? 15 : 85;
    const port = 50 + (y - 50) * 0.16;
    const trace = `M${x} ${y}H${left ? 34 : 66}L${left ? 43 : 57} ${port}H50`;
    const location = at ? `${at.x},${at.y}${side ?? ''}` : '';
    const open = state.devices[`barrier:${key}`]?.state === 'unlocked';
    return {
      ...base,
      x,
      y,
      trace,
      location,
      barrierState: node.barrier ? (open ? 'open' : 'closed') : null,
    };
  });
}
