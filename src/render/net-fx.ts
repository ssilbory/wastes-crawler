import type { NetState } from '../data/schemas/cwn/index.ts';
import { SERVER } from '../game/cwn/net/graph.ts';
import type { MapNode } from './net-map.ts';

export interface NetEffect {
  node: string;
  kind: 'run' | 'miss' | 'breach' | 'hit' | 'shield';
  message: string;
  defender?: string;
  damage?: number;
  shield?: number;
  hp?: number;
}

/** Compare the selected target before a resolved program with the network it left behind. */
export function programEffect(
  nodes: MapNode[],
  target: string,
  subject: string,
  before: { botches: number; damage: number },
  state: NetState,
  message: string,
): NetEffect {
  if (subject === 'avatar') {
    const damage = (state.damage[target] ?? 0) - before.damage;
    return { node: SERVER, defender: target, kind: damage ? 'hit' : 'miss', damage, message };
  }
  const prior = nodes.find((n) => n.key === target);
  // runProgram resolves the core before ordinary network checks.
  if (prior?.kind === 'core') {
    const hit = state.devices[target]?.state === 'sabotaged';
    return { node: target, kind: hit ? 'run' : 'miss', message };
  }
  const node = subject === 'datafile' ? SERVER : target;
  if (state.botches > before.botches) return { node, kind: 'miss', message };
  const breached =
    subject === 'barrier' &&
    prior?.barrierState === 'closed' &&
    state.devices[`barrier:${node}`]?.state === 'unlocked';
  return { node, kind: breached ? 'breach' : 'run', message };
}

/** A move or a round can draw several attacks. Show the total lost from each pool. */
export function hackerEffect(node: string, shield: number, hp: number): NetEffect | null {
  if (!shield && !hp) return null;
  const message = [shield && `Shielding −${shield}`, hp && `HP −${hp}`].filter(Boolean).join(' · ');
  return { node, kind: hp ? 'hit' : 'shield', shield, hp, message };
}
