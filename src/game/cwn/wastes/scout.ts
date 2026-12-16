// Scouting ahead with a flying drone (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Drone
// scouting): an hour's battery (3.8.0) once a day, a look at every hex around the crew. What waits
// in each is rolled now and kept for the day.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { neighbors, hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { droneStats } from '../drones.ts';
import { droneModEffects } from '../mod-effects.ts';
import { foeName, rollEncounter } from './meetings.ts';
import { viewOf } from './map.ts';
import { present } from './party.ts';
import { addLog, explore, type WastesContext } from './world.ts';

/** The drones an operator could send up now: flying, whole, not flown today, with a pilot. */
export function scouts(
  ctx: WastesContext,
  w: WastesWorld,
): { operator: string; drone: number; name: string }[] {
  return present(w).flatMap((o) =>
    o.skills.drive === undefined
      ? []
      : o.drones.flatMap((d, i) => {
          const mods = droneModEffects(ctx.rules.mods, d.mods);
          const stats = droneStats(ctx.data, ctx.rules.drones, d, mods);
          const ready =
            stats.move?.mode === 'fly' &&
            !stats.grounded &&
            d.hp > 0 &&
            !w.dronesFlown.includes(`${o.id}:${i}`);
          return ready ? [{ operator: o.id, drone: i, name: `${o.name}'s ${stats.name}` }] : [];
        }),
  );
}

export function scout(
  ctx: WastesContext,
  w: WastesWorld,
  operator: string,
  drone: number,
  rng: Rng,
): string | null {
  if (w.over || w.encounter) return 'not now';
  const pick = scouts(ctx, w).find((s) => s.operator === operator && s.drone === drone);
  if (!pick) return 'that drone can’t fly now';
  w.dronesFlown.push(`${operator}:${drone}`);
  const view = viewOf(ctx.content, w.map);
  const found: string[] = [];
  for (const h of neighbors(w.position).filter(view.passable)) {
    const key = hexKey(h);
    if (!(key in w.scouted)) w.scouted[key] = rollEncounter(ctx, w, h, rng);
    const entry = w.scouted[key] as number;
    if (entry >= 0)
      found.push(
        `${foeName(ctx, view.map.encounters[entry] as NonNullable<(typeof view.map.encounters)[number]>)} at ${key}`,
      );
  }
  explore(w, ctx);
  addLog(
    w,
    `${pick.name} scouts ahead: ${found.length > 0 ? found.join('; ') : 'nothing moving'}.`,
  );
  return null;
}
