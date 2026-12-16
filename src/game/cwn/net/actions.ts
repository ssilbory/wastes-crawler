// The other cyberspace actions (vendor/cwn-srd/ 4.2.4, 4.2.6): moving nodes, copying datafiles,
// and terminating programs.
import type { Cyberdeck, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { deckOf, fileSlots } from '../hacking.ts';
import type { SiteState } from '../crawl/levels.ts';
import { showTargets } from '../jobs/progress.ts';
import { pack } from '../wastes/party.ts';
import type { WastesContext } from '../wastes/world.ts';
import { sessionNodes } from './apply.ts';
import { activeDefenders, attackHacker, hackerOf } from './defenders.ts';
import { networkOf, SERVER } from './graph.ts';
import { cannot } from './programs.ts';

const session = (w: WastesWorld) => w.net as NonNullable<WastesWorld['net']>;
const stateOf = (w: WastesWorld): SiteState['net'] => (w.sites[session(w).site] as SiteState).net;

/**
 * 4.2.4 Move Nodes: one hop along a connection (the server to a device, or back), past any barrier
 * opened; defenders in the node left get a parting Stun. Wireless links can't move (4.1.2).
 */
export function moveNode(ctx: WastesContext, w: WastesWorld, rng: Rng, to: string): string | null {
  const why = cannot(w, 'move');
  if (why) return why;
  const s = session(w);
  if (s.via === 'wireless') return 'a wireless link can’t move nodes';
  const node = sessionNodes(ctx, w).find((n) => n.key === to);
  if (!node || to === s.node || (s.node !== SERVER && to !== SERVER)) return 'no connection there';
  const edge = to === SERVER ? s.node : to;
  const barred = sessionNodes(ctx, w).find((n) => n.key === edge)?.barrier === true;
  if (barred && stateOf(w).devices[`barrier:${edge}`]?.state !== 'unlocked')
    return 'a barrier blocks the way';
  s.move = true;
  // Defenders in the node left get a parting Stun (4.2.4); a Stun never ends the session.
  const shooters =
    s.node === SERVER ? activeDefenders(ctx, w).filter((x) => x.lines.includes('stun')) : [];
  for (const d of shooters) if (s.outUntil === null) attackHacker(ctx, w, rng, d, false);
  if (s.outUntil !== null) return null;
  s.node = to;
  s.log.push(`The avatar moves to the ${node.name.toLowerCase()}.`);
  return null;
}

/** 4.2.6 Copy File: a decrypted (or plain) datafile from the server into the deck's free Memory. */
export function copyFile(ctx: WastesContext, w: WastesWorld): string | null {
  const why = cannot(w, 'move');
  if (why) return why;
  const s = session(w);
  if (s.node !== SERVER) return 'datafiles are on the server';
  const net = networkOf(ctx, s.site) as NonNullable<ReturnType<typeof networkOf>>;
  const state = stateOf(w);
  const files = state.files[s.level] ?? { taken: 0, decrypted: 0 };
  if (files.taken >= net.paydata.files) return 'no datafiles left';
  if (net.paydata.encrypted && files.decrypted <= files.taken) return 'decrypt a datafile first';
  const o = hackerOf(w);
  const held = fileSlots(w, o);
  if (o.loaded.length + held >= (deckOf(ctx.data, o) as Cyberdeck).memory)
    return 'the deck’s Memory is full';
  s.move = true;
  state.files = { ...state.files, [s.level]: { ...files, taken: files.taken + 1 } };
  const goods = pack(w);
  goods.paydata = [...goods.paydata, { site: s.site, value: net.paydata.value, holder: o.id }];
  // A job may now lead back to whoever sent for it.
  showTargets(ctx, w);
  s.log.push(`${o.name} copies a datafile: paydata worth $${net.paydata.value}.`);
  return null;
}

/** 4.2.6 Terminate a Program: an Instant action, freeing its CPU. */
export function terminate(w: WastesWorld, index: number): string | null {
  const s = w.net;
  if (!s?.running[index]) return 'no such program running';
  s.running = s.running.filter((_, i) => i !== index);
  return null;
}
