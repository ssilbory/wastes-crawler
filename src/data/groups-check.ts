// Problems with the groups of foes on the maps' tables (docs/rules-adaptation.md, Chrome Wastes:
// Mixed groups): foes who wouldn't come together, too many of them, and leaders with no one to lead.
import type { CwnData, WastesContent, WastesRoadLine } from './schemas/cwn/index.ts';

/** The most foes a group can bring (Sam's call). */
const MOST = 10;

type Foe = Pick<WastesRoadLine, 'kind' | 'id'>;

/** Machines and mindless things, which people never travel with. */
const mindless = (w: WastesContent, f: Foe): boolean =>
  f.kind === 'machine' ||
  (f.kind === 'creature' && w.creatures.some((c) => c.id === f.id && c.mindless));

const most = ({ count }: Pick<WastesRoadLine, 'count'>): number =>
  typeof count === 'number' ? count : count.count * count.sides + count.modifier;

function lineProblems(w: WastesContent, e: WastesRoadLine): string[] {
  const { followers = [] } = e;
  const all = [e, ...followers];
  const problems: string[] = [];
  if (e.ride && (e.followers || e.leads || e.pack))
    problems.push('foes in vehicles bring no group');
  if (followers.some((f) => mindless(w, f) !== mindless(w, e)))
    problems.push('people never travel with machines or mindless foes');
  if (new Set(all.map((f) => `${f.kind}:${f.id}`)).size < all.length)
    problems.push('a kind is listed twice');
  if (all.length > 1 || e.pack) {
    const n = all.reduce((sum, f) => sum + most(f), 0);
    if (n > MOST) problems.push(`up to ${n} foes, more than ${MOST}`);
  }
  if (e.leads && (!e.followers || e.count !== 1))
    problems.push('a leader is one foe with followers');
  return problems;
}

export function groupProblems(cwn: CwnData, w: WastesContent): string[] {
  const known = new Set([
    ...cwn.npcs.map((n) => `npc:${n.id}`),
    ...w.machines.map((m) => `machine:${m.id}`),
    ...w.creatures.map((c) => `creature:${c.id}`),
  ]);
  return [
    ...w.maps.flatMap((m) =>
      m.encounters.flatMap((e) => lineProblems(w, e).map((p) => `${m.id}: ${e.id}: ${p}`)),
    ),
    ...Object.keys(w.groups.names)
      .filter((key) => !known.has(key))
      .map((key) => `groups/names: unknown ${key}`),
  ];
}
