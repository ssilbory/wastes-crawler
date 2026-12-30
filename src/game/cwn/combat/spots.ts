// Cover to stand behind on foot (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Cover spots;
// vendor/cwn-srd/ 2.4.5.2): whose spot is whose, and what it takes off a shot. Who holds a spot is
// read from the combatants, never kept twice.
import type { CoverArt, GroundPlace } from '../../../data/schemas/cwn/index.ts';
import {
  GUNLINK_COVER,
  HALF_COVER,
  HEAVY_COVER,
  nearer,
  step,
  type Band,
} from '../../../rules/cwn/bands.ts';
import type { Battle, Combatant, CombatWeapon, Side } from './types.ts';

export interface Spot {
  id: string;
  side: Side;
  band: 'far' | 'close';
  cover: 'light' | 'heavy';
  /** How many fit behind it. */
  room: 1 | 2;
  art: CoverArt;
  /** As it reads after "the": "concrete wall". */
  name: string;
}

/** The ground of a fight on foot, with the cover on it. */
export interface Ground {
  place: GroundPlace;
  spots: Spot[];
}

/** What a spot takes off a ranged attack's roll, before any Gunlink. */
export const penaltyOf = (s: Pick<Spot, 'cover'>): number =>
  s.cover === 'heavy' ? HEAVY_COVER : HALF_COVER;

/** The spot someone is in, if any. */
export const spotOf = (b: Pick<Battle, 'ground'>, c: Pick<Combatant, 'spot'>): Spot | undefined =>
  c.spot === undefined ? undefined : b.ground?.spots.find((s) => s.id === c.spot);

export const holdersOf = (b: Battle, s: Spot): Combatant[] =>
  b.combatants.filter((c) => c.spot === s.id);

export const hasRoom = (b: Battle, s: Spot): boolean => holdersOf(b, s).length < s.room;

/** In the same band or the next one, as far as a move goes (2.4.4). */
const near = (from: Band, s: Spot): boolean =>
  from === s.band || step(from, nearer(s.band, from)) === s.band;

/** Why this spot can't be taken from where they stand, or null; the moving itself aside. */
export function spotProblem(b: Battle, c: Combatant, id: string): string | null {
  const s = b.ground?.spots.find((x) => x.id === id);
  if (c.kind === 'drone' || c.kind === 'spirit') return 'drones and spirits don’t use cover';
  if (!s || s.side !== c.side) return 'no such cover';
  if (c.spot === s.id) return 'already behind it';
  if (!near(c.band, s)) return 'out of reach';
  return hasRoom(b, s) ? null : 'no room behind it';
}

/** The spots they could move to now, best first: heavy before light, then without changing band. */
export function spotsInReach(b: Battle, c: Combatant): Spot[] {
  const rank = (s: Spot) => penaltyOf(s) * 2 - (s.band === c.band ? 1 : 0);
  return (b.ground?.spots ?? [])
    .filter((s) => spotProblem(b, c, s.id) === null)
    .sort((x, y) => rank(x) - rank(y));
}

/** The best free spot in reach, if it covers them better than they are now; `here`, in their band. */
export function betterSpot(b: Battle, c: Combatant, here = false): Spot | undefined {
  const now = spotOf(b, c);
  const best = spotsInReach(b, c).find((s) => !here || s.band === c.band);
  return best && penaltyOf(best) < (now ? penaltyOf(now) : 0) ? best : undefined;
}

/** Whether taking it is a move toward the foe, which Mislead can turn. */
export const movesIn = (c: Combatant, s: Spot): boolean => nearer(s.band, c.band);

/**
 * What the target's cover takes off an attack at range: nothing in the melee band; on ground with
 * cover, their spot's, less 2 for a firearm on a working Gunlink (2.4.5.2); elsewhere half cover.
 */
export function coverOf(b: Battle, weapon: CombatWeapon | null, target: Combatant): number {
  if (target.band === 'melee') return 0;
  if (!b.ground) return target.cover ? HALF_COVER : 0;
  const s = spotOf(b, target);
  return s ? Math.min(0, penaltyOf(s) + (weapon?.gunlink ? GUNLINK_COVER : 0)) : 0;
}

/** Gives up a spot, as anyone out of the fight or gone over to the other side does. */
export function freeSpot(c: Combatant): void {
  delete c.spot;
}

/** Leaves whatever cover they have: they move, are pulled out of it, or fall. */
export function leaveSpot(c: Combatant): void {
  c.cover = false;
  freeSpot(c);
}
