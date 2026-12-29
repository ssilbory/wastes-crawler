// What the crew sees inside a Chrome crawl site: notes on its square and the one ahead, and the
// target readout (foes, a locked door, a spotted trap, or the edge ahead).
import { findHideout } from '../game/cwn/crawl/hideout-site.ts';
import { fightGroups, liveAt, lockKey, type Here } from '../game/cwn/crawl/levels.ts';
import { ALERT_WORDS, vehicleParked } from '../game/cwn/crawl/raid.ts';
import { rideName } from '../game/cwn/wastes/hideouts.ts';
import { foeName, mixedText } from '../game/cwn/wastes/groups.ts';
import { findRung } from '../game/cwn/wastes/setting.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { ahead } from '../rules/grid.ts';

/** The difficulty of the locked door the crew faces, '?' when the level lists no lock, or null. */
function lockAhead(h: Here): number | '?' | null {
  const { at, facing, level } = h.crawl;
  if (!h.map.locked(at, facing) || h.state.unlocked.includes(lockKey(level, at, facing)))
    return null;
  const key = lockKey(level, at, facing);
  return h.level.locks.find((l) => lockKey(level, l.at, l.side) === key)?.difficulty ?? '?';
}

/** The names of the spotted traps on the square ahead. */
function trapsAhead(ctx: WastesContext, h: Here): string[] {
  const front = ahead(h.crawl.at, h.crawl.facing);
  if (!h.map.inBounds(front)) return [];
  const spotted = (x: number, y: number) =>
    h.state.spotted.includes(`${h.crawl.level}:${x},${y}:trap`);
  return liveAt(h, front)
    .flatMap((f) => (f.kind === 'trap' && spotted(f.at.x, f.at.y) ? [f.trap] : []))
    .map((id) => ctx.crawl.traps.find((t) => t.id === id)?.name ?? 'A trap');
}

/** What the crew sees where it stands and just ahead. */
export function crawlNotes(ctx: WastesContext, h: Here): string[] {
  const out: string[] = [];
  const cell = h.map.cell(h.crawl.at);
  if (cell === 'up') out.push(h.crawl.level === 0 ? 'The way out to the rig.' : 'Stairs up.');
  if (cell === 'down') out.push('Stairs down.');
  for (const f of liveAt(h, h.crawl.at)) {
    if (f.kind === 'cache') out.push('A cache of salvage.');
    if (f.kind === 'safe') out.push(`A locked safe (difficulty ${f.difficulty}).`);
    if (f.kind === 'terminal') out.push('A dead terminal: it wants a hacker.');
    if (f.kind === 'vehicle' && vehicleParked(h.crawl)) {
      const model = findHideout(ctx, h.crawl.raid?.hideout as string)?.hideout.vehicle as string;
      out.push(`The camp’s ${rideName(ctx, { model }).toLowerCase()}, parked.`);
    }
  }
  const lock = lockAhead(h);
  if (lock !== null) out.push(`A locked door ahead (difficulty ${lock}).`);
  for (const name of trapsAhead(ctx, h)) out.push(`${name} ahead.`);
  return out;
}

/** How roused a raided camp is, or null outside a raid. */
export const alertLine = (h: Here): string | null =>
  h.crawl.raid ? `The camp is ${ALERT_WORDS[h.crawl.raid.alert]}` : null;

/** The crawl's target readout: who attacks, else what blocks the way ahead, else the edge. */
export function crawlTarget(ctx: WastesContext, h: Here): string {
  const fight = h.crawl.fight;
  if (fight) {
    if (fight.sentry && !fight.foes) return 'A sentry gun';
    const kinds = fightGroups(fight);
    if (!fight.rung && kinds.length > 1)
      return mixedText(
        ctx,
        kinds.map((g) => ({ e: g.foes, count: g.count })),
      ) as string;
    const groups = kinds.map((g) => `${g.count} × ${foeName(ctx, g.foes)}`);
    if (groups.length === 0) groups.push(`${fight.count} × foes`);
    const leader = fight.sentry
      ? ctx.crawl.sentries.find((s) => s.id === fight.sentry)?.name
      : findRung(ctx, fight.rung)?.boss?.name;
    const all = leader ? [leader, ...groups] : groups;
    return all.length > 2 ? `${all.slice(0, -1).join(', ')}, and ${all.at(-1)}` : all.join(' and ');
  }
  if (lockAhead(h) !== null) return 'Locked door ahead';
  const trap = trapsAhead(ctx, h)[0];
  if (trap) return `${trap} ahead`;
  const edge = h.map.edge(h.crawl.at, h.crawl.facing);
  return edge === 'door' ? 'Door ahead' : edge === 'open' ? 'Passage ahead' : 'Wall ahead';
}
