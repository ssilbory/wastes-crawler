// Choosing where to go, and a sensible default plan for each quarter so a player can pass time in
// one click: hike by day toward a destination; make camp in the evening and sleep in shifts with
// someone always on watch (docs/rules-adaptation.md, Overland travel). A crafter with work and
// tools crafts every camp shift they don't sleep, and is spared the watch; with the rations out they
// look for food if no one else is free to (Sam's calls).
import { hexKey, type Hex } from '../../rules/hex.ts';
import type { GameData } from '../character/context.ts';
import { campProject } from './crafting.ts';
import { carriesFirewood, harshHere } from './firewood.ts';
import { alive, bestAt, checkBonus } from './members.ts';
import { firstGuide } from './npcs.ts';
import { hexesToAvoid } from './groves.ts';
import { nearestTown, pathToward, regionMap, knownHexes } from './region.ts';
import { servedHere } from './siege-state.ts';
import type { Activity, Member, QuarterPlan, World } from './types.ts';

/** Sets a destination the party can head toward, even under fog; false if it can get no closer. */
export function setDestination(w: World, data: GameData, to: Hex | null): boolean {
  if (to === null || hexKey(to) === hexKey(w.position)) {
    w.destination = null;
    return to !== null;
  }
  const map = regionMap(data, w.region);
  if (!pathToward(map, w.position, to, knownHexes(map, w), hexesToAvoid(w, data, to))) return false;
  w.destination = to;
  return true;
}

/** Targets the town cheapest to reach through known hexes; its name, or null if none is in reach. */
export function headForTown(w: World, data: GameData): string | null {
  const map = regionMap(data, w.region);
  const town = nearestTown(map, w.position, knownHexes(map, w), hexesToAvoid(w, data));
  if (!town) return null;
  w.destination = { col: town.col, row: town.row };
  return town.name;
}

/** The planned route, for drawing it on the map. */
export function route(w: World, data: GameData): Hex[] {
  if (!w.destination) return [];
  const map = regionMap(data, w.region);
  const avoid = hexesToAvoid(w, data);
  return pathToward(map, w.position, w.destination, knownHexes(map, w), avoid) ?? [];
}

const survivor = (m: Member) => Object.hasOwn(m.character.skills, 'survive');

const able = (w: World) => alive(w).filter((m) => m.character.hp.current > 0);

function others(list: Member[], ...skip: (Member | undefined)[]): Member[] {
  return list.filter((m) => !skip.includes(m));
}

/** The suggested plan; `prefer` asks for a hike (given a destination) or a camp regardless. */
export function suggestPlan(w: World, data: GameData, prefer?: QuarterPlan['kind']): QuarterPlan {
  const party = able(w);
  const inTown = servedHere(w, data);
  const leader = bestAt(data, party, 'survive', ['wis']);
  if (w.destination && prefer !== 'camp' && (w.quarter < 2 || prefer === 'hike')) {
    const watcher = bestAt(data, others(party, leader), 'notice', ['wis']) ?? leader;
    // A Wilderness Guide leads when no PC would do better than the guide's +1.
    const guide = firstGuide(w, data);
    const pc = leader && checkBonus(data, leader, 'survive', ['wis']);
    const lead =
      guide && (pc === undefined || pc < data.content.npcRules.skillBonus)
        ? guide.id
        : (leader?.id ?? null);
    return { kind: 'hike', leader: lead, watcher: watcher?.id ?? null };
  }
  const activities: Record<string, Activity> = {};
  const set = (m: Member | undefined, a: Activity) => m && (activities[m.id] = a);
  if (inTown) {
    for (const m of party) set(m, w.quarter >= 2 ? 'sleep' : 'rest');
    return { kind: 'camp', activities };
  }
  const crafters = party.filter((m) => campProject(w, data, m));
  const free = others(party, ...crafters);
  const starving = w.rations === 0;
  if (w.quarter < 2) {
    for (const m of party) set(m, crafters.includes(m) ? 'craft' : 'rest');
    const forager = bestAt(data, free.length === 0 && starving ? party : free, 'survive', ['wis']);
    set(forager, 'forage');
    set(bestAt(data, others(free, forager), 'survive', ['wis']), 'hunt');
    return { kind: 'camp', activities };
  }
  // Evening: one makes camp, one keeps watch, the rest sleep. Night: whoever is still awake sleeps,
  // and someone already rested takes the watch. A crafter watches only if no one else can. Those
  // with Survival who have slept go for food rather than rest, and crafters craft (Sam's call).
  const watch = (list: Member[]) =>
    bestAt(data, others(list, ...crafters), 'notice', ['wis']) ??
    bestAt(data, list, 'notice', ['wis']);
  for (const m of party) set(m, m.slept ? 'rest' : 'sleep');
  if (w.quarter === 2) {
    if (w.camp !== 'made') set(leader, 'make-camp');
    // Once camp is made, the leader can cover for an otherwise busy party.
    const leaderOnWatch = w.camp === 'made' && free.length === 1 && free[0] === leader;
    const watcher = leaderOnWatch ? leader : (watch(others(party, leader)) ?? leader);
    set(watcher, 'watch');
    // On a cold night with no wood packed, someone looks for some in case the camp fails (Sam's
    // call), unless the land is treeless (Water and fuel).
    const wood = !regionMap(data, w.region).terrainAt(w.position).treeless;
    if (harshHere(w, data) && wood && w.camp !== 'made' && !carriesFirewood(w, data))
      set(bestAt(data, others(free, leader, watcher), 'survive', ['wis']), 'firewood');
  } else {
    // Spare working crafters first, then those who could gather food.
    const rested = party.filter((m) => m.slept);
    const plain = rested.filter((m) => !crafters.includes(m) && !survivor(m));
    set(watch(plain.length > 0 ? plain : rested), 'watch');
  }
  // Someone awake goes for food: a survivor if there is one, and a crafter only with the rations
  // out and no one else free (Sam's calls).
  const awake = party.filter((m) => activities[m.id] === 'rest');
  const spare = others(awake, ...crafters);
  const hunters = spare.filter(survivor);
  const forager = bestAt(
    data,
    [hunters, spare, starving ? awake : []].find((list) => list.length > 0) ?? [],
    'survive',
    ['wis'],
  );
  set(forager, 'forage');
  set(bestAt(data, others(hunters, forager), 'survive', ['wis']), 'hunt');
  for (const m of crafters) if (activities[m.id] === 'rest') set(m, 'craft');
  return { kind: 'camp', activities };
}
