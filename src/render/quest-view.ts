// Text and map marks for quests. Pure reads of game state.
import type { Dungeon, Quest } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { captiveOf } from '../game/world/npcs.ts';
import { entrancesIn } from '../game/dungeon/ruins.ts';
import { currentStep, payerPlace, payerTown, questOf } from '../game/world/quests.ts';
import { regionMap } from '../game/world/region.ts';
import type { World } from '../game/world/types.ts';
import type { Hex } from '../rules/hex.ts';

/**
 * The home towns of freed captives travelling with the party, on its map (Sam's call,
 * docs/rules-adaptation.md, NPCs): revealed through the fog, so the party knows where to take them.
 */
export function captiveHomes(w: World, data: GameData): Hex[] {
  return homes(w, data).map(({ col, row }) => ({ col, row }));
}

/** Each freed captive's home on the party's map, named for them. */
function homes(w: World, data: GameData): (Hex & { name: string })[] {
  const sites = regionMap(data, w.region).sites;
  return w.npcs.flatMap((n) => {
    if (n.kind !== 'captive') return [];
    const c = captiveOf(data, n.type);
    const home = sites.find((s) => s.id === c.destination);
    return home ? [{ col: home.col, row: home.row, name: `${c.name}'s home` }] : [];
  });
}

/** A freed captive the party is taking home, as the quest log lists it (Sam's call). */
export interface Escort {
  /** The NPC's id in the party. */
  id: string;
  name: string;
  status: string;
  /** Their home on the party's map; null when it lies in another region. */
  target: Hex | null;
}

/**
 * Each freed captive travelling with the party, listed in the quest log beside the quests: where
 * they are bound and what bringing them there pays (docs/rules-adaptation.md, NPCs: Rescues).
 */
export function captiveEscorts(w: World, data: GameData): Escort[] {
  const sites = regionMap(data, w.region).sites;
  return w.npcs.flatMap((n) => {
    if (n.kind !== 'captive') return [];
    const c = captiveOf(data, n.type);
    const home = sites.find((s) => s.id === c.destination);
    return [
      {
        id: n.id,
        name: `Escort ${c.name}`,
        status: `Bring them to ${townName(data, c.destination)}: ${c.reward} crowns and ${c.xp} XP each.`,
        target: home ? { col: home.col, row: home.row } : null,
      },
    ];
  });
}

/** A town's name from its id, in any region, so a captive's home far off still reads by name. */
export const townName = (data: GameData, id: string): string =>
  data.content.regions.flatMap((r) => r.sites).find((s) => s.id === id)?.name ?? id;

/**
 * The hex on the party's map where a quest's current step waits, or where a finished one is paid
 * for; null when it is elsewhere, or the quest is over.
 */
export function questTarget(w: World, data: GameData, id: string): Hex | null {
  const st = w.quests[id];
  if (st?.status === 'ready') {
    const town = payerTown(data, questOf(data, id));
    return town.region === w.region ? { col: town.col, row: town.row } : null;
  }
  if (st?.status !== 'active') return null;
  const o = currentStep(w, data, id);
  if (!o) return null;
  if (o.kind === 'slay' || o.kind === 'scout') return o.region === w.region ? o.hex : null;
  if (o.kind === 'escort' || o.kind === 'deliver' || o.kind === 'free') {
    const to = o.kind === 'free' ? o.town : o.to;
    const town = regionMap(data, w.region).sites.find((s) => s.id === to);
    return town ? { col: town.col, row: town.row } : null;
  }
  // A delve step marks its dungeon's entrance; content checks guarantee the dungeon.
  const d = data.content.dungeons.find((x) => x.id === o.dungeon) as Dungeon;
  return d.region === w.region ? d.entrance : null;
}

/** Hexes on the party's map where quests wait or are paid for. */
export function questTargets(w: World, data: GameData): Hex[] {
  return Object.keys(w.quests).flatMap((id) => questTarget(w, data, id) ?? []);
}

/**
 * The same hexes with what waits there by name, for the map's tooltip (src/render/map-tip.ts):
 * each quest's name, and each freed captive's home.
 */
export function questPlaces(w: World, data: GameData): (Hex & { name: string })[] {
  const quests = Object.keys(w.quests).flatMap((id) => {
    const at = questTarget(w, data, id);
    return at ? [{ ...at, name: questOf(data, id).name }] : [];
  });
  return [...quests, ...homes(w, data)];
}

/**
 * Hexes the party knows of without having seen them, drawn as if it had travelled there (Sam's
 * call): where its quests wait or pay, freed captives' homes, and ways down a rumor told of.
 */
export function revealedHexes(w: World, data: GameData): Hex[] {
  const heard = entrancesIn(data, w.region, w.rumors).filter((e) => e.heard);
  return [
    ...questTargets(w, data),
    ...captiveHomes(w, data),
    ...heard.map((e) => ({ col: e.col, row: e.row })),
  ];
}

/**
 * "60 crowns, 3 XP, 2d6 loot", or a raising quest's free raising; `noXp` (hardcore's No quest XP)
 * leaves the XP out.
 */
export function rewardText(q: Quest, noXp = false): string {
  if (q.reward.raise) return 'one dead PC raised';
  const loot = q.reward.loot.map((d) => `${d.count}d${d.sides}`).join(' + ');
  return [`${q.reward.crowns} crowns`, !noXp && `${q.reward.xp} XP`, loot && `${loot} loot`]
    .filter(Boolean)
    .join(', ');
}

/** Where a taken quest stands: its current step, or what's left to do. */
export function questStatus(w: World, data: GameData, id: string): string {
  const st = w.quests[id];
  if (!st) return 'Not taken.';
  const q = questOf(data, id);
  if (st.status === 'done') return 'Done.';
  if (st.status === 'failed') return 'Failed.';
  if (st.status === 'ready') return `Done: return to ${payerPlace(data, q)} for the reward.`;
  const left = questDeadline(w, data, id);
  return `${currentStep(w, data, id)?.text ?? ''}${left ? ` ${left}.` : ''}`;
}

/**
 * Days left on a taken quest, or null without a limit: it fails at the end of the day the count
 * reaches 0, so that day reads as the last (Sam's call, docs/rules-adaptation.md, Quests).
 */
export function questDeadline(w: World, data: GameData, id: string): string | null {
  const { deadlineDays } = questOf(data, id);
  const st = w.quests[id];
  if (deadlineDays === undefined || !st) return null;
  const left = deadlineDays - (w.day - st.acceptedDay);
  return left <= 0 ? 'Last day' : `${left} ${left === 1 ? 'day' : 'days'} left`;
}
