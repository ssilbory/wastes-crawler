// A parked rig's nights (docs/rules-adaptation.md, Chrome Wastes: Rig nights): the hex's encounter
// check, for those who stayed to fight, or thieves with no one there.
import type {
  Away,
  RigNight,
  WastesRoadLine,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { thievesTake } from '../../../rules/cwn/wastes.ts';
import type { Rng } from '../../../rules/rng.ts';
import { squatting } from './care.ts';
import { bringsGroup, groupKeys, groupText, rollGroup } from './groups.ts';
import { noteMet } from './known-foes.ts';
import { viewOf } from './map.ts';
import { nightAmbush } from './night-ambush.ts';
import { rigCrew, rigGuards, rigManned } from './party.ts';
import { statLine } from './passengers.ts';
import { addLog, type WastesContext } from './world.ts';

export const quiet: RigNight = { event: 'quiet', entry: null, fuel: 0, bullets: 0, scrap: 0 };

/** Thieves go through the rig: never for what's carried for a job, nor the rig itself. */
export function rob(
  ctx: WastesContext,
  w: WastesWorld,
  away: Away,
  /** Whether a hired guard fought them for it. */
  guarded = false,
): void {
  const { rig, stash } = w;
  const took = thievesTake(
    { spare: rig.spare, tank: rig.fuel, bullets: stash.bullets, scrap: stash.scrap },
    ctx.content.thieves,
    guarded ? ctx.content.thievesGuarded : undefined,
  );
  rig.spare -= took.spare;
  rig.fuel -= took.tank;
  stash.bullets -= took.bullets;
  stash.scrap -= took.scrap;
  const { bullets, scrap } = took;
  const fuel = took.spare + took.tank;
  away.lastNight = { event: 'robbed', entry: null, fuel, bullets, scrap };
  addLog(
    w,
    `Thieves strip the rig of ${Math.round(fuel * 10) / 10} fuel, ${bullets} bullets, and ${scrap} scrap.`,
  );
}

/**
 * The parked rig's night: the hex's encounter check, as at any camp, with all who stayed keeping
 * watch in turns. Whether those at the rig rested.
 */
export function rigNight(ctx: WastesContext, w: WastesWorld, away: Away, rng: Rng): boolean {
  away.nights += 1;
  // A journey can pass several nights before the player looks.
  if (away.lastNight && away.lastNight.event !== 'quiet')
    away.trouble = { ...away.lastNight, day: w.day - 1 };
  away.lastNight = { ...quiet };
  const crew = rigCrew(w);
  // Foes already at the rig keep others off until they are dealt with.
  const waiting = away.rigEncounter !== null;
  const ambush = waiting
    ? null
    : nightAmbush(
        ctx,
        { ...w, crew, position: away.rigAt, away: null },
        rng,
        Object.fromEntries(crew.map((o) => [o.id, 'watch'])),
        rigGuards(w).map((g) => statLine(ctx, g).skill),
      );
  if (ambush && !rigManned(w)) rob(ctx, w, away);
  else if (ambush) {
    const { entry, seen } = ambush;
    const e = viewOf(ctx.content, w.map).map.encounters[entry] as WastesRoadLine;
    // Hired guards bring no more foes, and guards alone meet the fewest.
    const n = rollGroup(ctx, w, e, crew.length, rng);
    away.rigEncounter = {
      entry,
      ...n,
      hostile: true,
      scouted: false,
      caught: false,
      ambush: seen,
      group: 'rig',
    };
    away.lastNight = { ...quiet, event: 'attacked', entry, ...(bringsGroup(e) && { came: n }) };
    noteMet(w, groupKeys(e, n));
    addLog(w, `${groupText(ctx, e, n)} come at the parked rig in the night.`);
  }
  away.lostRest = waiting || ambush !== null || squatting(ctx, w) || w.rig.hp === 0;
  return !away.lostRest;
}
