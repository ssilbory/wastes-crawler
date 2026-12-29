// What the overland map plays back after the party travels: the hexes it entered and how it went.
// Kept by the map screen only, never in the save.
import type { GameData } from '../../game/character/context.ts';
import { alive } from '../../game/world/members.ts';
import type { MarkerFigure } from '../../data/schemas/index.ts';
import { allMounted, mountOf, mountType } from '../../game/world/mounts.ts';
import type { Member, World } from '../../game/world/types.ts';
import type { TravelForm } from '../../render/hex-view.ts';
import { distance, hexKey, type Hex } from '../../rules/hex.ts';

export interface Trip {
  /** How the party set off, and how it goes about once there. */
  form: TravelForm;
  arrival: TravelForm;
  /** From the starting hex to the stop, or the stop alone when the way there isn't known. */
  path: Hex[];
}

/** What a member rides: a mount, or a Beastmaster's companion as the animal it looks most like. */
function steedOf(w: World, data: GameData, m: Member): MarkerFigure | undefined {
  const mount = mountOf(w, m.id);
  if (mount) return mountType(data, mount.type).figure;
  const kind = m.companion?.ridden ? m.companion.type : null;
  return data.content.mountRules.companionMounts.find((c) => c.monster === kind)?.figure;
}

/**
 * The animal under the first rider in the party's order, once everyone rides. Centaurs count as
 * mounted, but a party of them alone still goes on foot.
 */
export function travelForm(w: World, data: GameData): TravelForm {
  if (w.coach) return 'coach';
  const steed = alive(w)
    .map((m) => steedOf(w, data, m))
    .find((s) => s !== undefined);
  return steed && allMounted(w, data) ? steed : 'foot';
}

/** The trip from `start` over the hexes in `trail`, or null when there is nothing to show. */
export function tripOf(
  w: World,
  data: GameData,
  form: TravelForm,
  start: Hex,
  trail: readonly Hex[],
): Trip | null {
  if (trail.length === 0 && hexKey(w.position) === hexKey(start)) return null;
  if (w.encounter || w.dungeon || w.realmEnd === 'reached' || alive(w).length === 0) return null;
  const path = [start, ...trail];
  const known =
    hexKey(path.at(-1) as Hex) === hexKey(w.position) &&
    path.slice(1).every((h, i) => distance(path[i] as Hex, h) === 1);
  return { form, arrival: travelForm(w, data), path: known ? path : [{ ...w.position }] };
}

/** Plays a travel action and tells the trip it made. */
export function takeTrip<T>(
  w: World,
  data: GameData,
  act: (trail: Hex[]) => T,
): { result: T; trip: Trip | null } {
  const [start, form, trail] = [{ ...w.position }, travelForm(w, data), [] as Hex[]];
  const result = act(trail);
  return { result, trip: tripOf(w, data, form, start, trail) };
}
