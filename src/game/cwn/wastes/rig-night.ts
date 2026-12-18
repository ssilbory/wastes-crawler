// A parked rig's nights (docs/rules-adaptation.md, Chrome Wastes: Rig nights): the hex's encounter
// check, for those who stayed to fight, or thieves with no one there.
import type {
  Away,
  RigNight,
  WastesEncounter,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { thievesTake } from '../../../rules/cwn/wastes.ts';
import type { Rng } from '../../../rules/rng.ts';
import { foeName, groupSize } from './meetings.ts';
import { encounterKey, noteMet } from './known-foes.ts';
import { viewOf } from './map.ts';
import { nightAmbush } from './night-ambush.ts';
import { rigCrew } from './party.ts';
import { addLog, type WastesContext } from './world.ts';

const quiet: RigNight = { event: 'quiet', entry: null, fuel: 0, bullets: 0, scrap: 0 };

/** Thieves go through the rig: never for what's carried for a job, nor the rig itself. */
export function rob(ctx: WastesContext, w: WastesWorld, away: Away): void {
  const { rig, stash } = w;
  const took = thievesTake(
    { spare: rig.spare, tank: rig.fuel, bullets: stash.bullets, scrap: stash.scrap },
    ctx.content.thieves,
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
      );
  if (ambush && crew.length === 0) rob(ctx, w, away);
  else if (ambush) {
    const { entry, seen } = ambush;
    const e = viewOf(ctx.content, w.map).map.encounters[entry] as WastesEncounter;
    const count = groupSize(rng, e);
    away.rigEncounter = {
      entry,
      count,
      hostile: true,
      scouted: false,
      caught: false,
      ambush: seen,
      group: 'rig',
    };
    away.lastNight = { ...quiet, event: 'attacked', entry };
    noteMet(w, [encounterKey(e)]);
    addLog(w, `${count} × ${foeName(ctx, e)} come at the parked rig in the night.`);
  }
  away.lostRest = waiting || ambush !== null || w.living.squatting || w.rig.hp === 0;
  return !away.lostRest;
}
