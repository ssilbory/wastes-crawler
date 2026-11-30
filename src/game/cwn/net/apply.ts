// What a successful program does in a crawl site's network (vendor/cwn-srd/ 4.3.4 Verbs, with Sam's
// calls in docs/rules-adaptation.md, Chrome Wastes: Networks): ongoing programs held, devices
// turned off or opened, the level analyzed or sealed, datafiles decrypted, barriers opened.
import type { ProgramSubject, ProgramVerb, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { glitchRounds } from '../../../rules/cwn/cyberspace.ts';
import { cellKey } from '../../../rules/grid.ts';
import { here, type Crawl, type SiteState } from '../crawl/levels.ts';
import type { WastesContext } from '../wastes/world.ts';
import { hackerOf } from './defenders.ts';
import { nodesOf, SERVER, type NetNode } from './graph.ts';

export const ONGOING = ['blind', 'delude', 'glitch', 'hijack'];

const session = (w: WastesWorld) => w.net as NonNullable<WastesWorld['net']>;
const stateOf = (w: WastesWorld): SiteState['net'] => (w.sites[session(w).site] as SiteState).net;

/** The session level's nodes. */
export function sessionNodes(ctx: WastesContext, w: WastesWorld): NetNode[] {
  return nodesOf(ctx, here(ctx, w), session(w).level);
}

function seal(ctx: WastesContext, w: WastesWorld): void {
  const state = stateOf(w);
  const level = session(w).level;
  if (!state.sealed.includes(level)) state.sealed.push(level);
}

/** What a successful program does to its target. */
export function apply(
  ctx: WastesContext,
  w: WastesWorld,
  verb: ProgramVerb,
  subject: ProgramSubject,
  target: string,
): string {
  const s = session(w);
  const state = stateOf(w);
  const h = here(ctx, w);
  if (ONGOING.includes(verb.id)) {
    const until =
      verb.id === 'glitch' ? s.round + glitchRounds(hackerOf(w).skills.program ?? null) : null;
    s.running.push({ verb: verb.id, subject: subject.id, node: target, until });
    return `${verb.name} ${subject.name} runs.`;
  }
  if (subject.id === 'datafile' && verb.id === 'analyze') {
    const lv = h.levels[s.level] as typeof h.level;
    const rows = (lv.rows.length - 1) / 2;
    const cols = ((lv.rows[0] as string).length - 1) / 2;
    const all = Array.from({ length: rows * cols }, (_, i) =>
      cellKey({ x: i % cols, y: Math.floor(i / cols) }),
    );
    (w.crawl as Crawl).seen = { ...(w.crawl as Crawl).seen, [s.level]: all };
    for (const f of lv.features)
      if (f.kind === 'trap') h.state.spotted.push(`${s.level}:${f.at.x},${f.at.y}:trap`);
    if (!state.analyzed.includes(s.level)) state.analyzed.push(s.level);
    return 'The level’s map, its traps, and its foes come up.';
  }
  if (subject.id === 'datafile') {
    const files = state.files[s.level] ?? { taken: 0, decrypted: 0 };
    state.files = { ...state.files, [s.level]: { ...files, decrypted: files.decrypted + 1 } };
    return 'A datafile is decrypted.';
  }
  if (subject.id === 'barrier' && target === SERVER) {
    seal(ctx, w);
    return 'The level is sealed: nothing wanders in.';
  }
  if (subject.id === 'barrier') {
    state.devices[`barrier:${target}`] = { state: verb.id === 'unlock' ? 'unlocked' : 'locked' };
    return `The barrier is ${verb.id === 'unlock' ? 'open' : 'shut'}.`;
  }
  const node = sessionNodes(ctx, w).find((n) => n.key === target) as NetNode;
  if (verb.id === 'deactivate' || verb.id === 'sabotage') {
    state.devices[target] = { state: verb.id === 'deactivate' ? 'off' : 'sabotaged' };
    return `The ${node.name.toLowerCase()} goes dead.`;
  }
  state.devices[target] = { state: verb.id === 'unlock' ? 'unlocked' : 'locked' };
  if (node.kind === 'door') {
    const key = target.slice('door:'.length);
    h.state.unlocked =
      verb.id === 'unlock' ? [...h.state.unlocked, key] : h.state.unlocked.filter((k) => k !== key);
    if (verb.id === 'unlock') state.sealed = state.sealed.filter((l) => l !== s.level);
    const doors = sessionNodes(ctx, w).filter((n) => n.kind === 'door');
    if (verb.id === 'lock' && doors.every((n) => state.devices[n.key]?.state === 'locked'))
      seal(ctx, w);
  }
  return `The ${node.name.toLowerCase()} is ${verb.id === 'unlock' ? 'unlocked' : 'locked'}.`;
}
