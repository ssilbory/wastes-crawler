// A day ending at the rig (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.5.2, 2.5.3), with
// Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Camp): a night without rest heals no one.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { naturalHealing } from '../../../rules/cwn/wastes.ts';
import type { Rng } from '../../../rules/rng.ts';
import { repairRig, type RigWork } from './repairs.ts';
import { dailyCare, squatting } from './care.ts';
import { refreshAccess } from './access.ts';
import { morningMagic } from './magic.ts';
import { restMods } from './mod-charges.ts';
import { worsen } from './infection.ts';
import { hasArt } from '../graced.ts';
import { hasTrait } from '../race.ts';
import { VITALITY_HEALING } from '../../../rules/cwn/graced.ts';
import { upkeep } from './upkeep.ts';
import { restPassengers } from './passengers.ts';
import { faceRigFoes } from './losses.ts';
import { onFoot, partyVehicle, ridesWithRig, withRig } from './party.ts';
import { rigNight } from './rig-night.ts';
import { siteHere } from './sites.ts';
import type { WastesContext } from './world.ts';

/** Why the crew can't drive, camp, or spend a day now, if it can't. */
export function blocked(w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  return w.crawl ? 'the crew is inside a site' : null;
}

/**
 * 2.5.3: why tonight brings no rest, as the night begins: unfed (squatting), no working vehicle to
 * sleep in, or a party on foot camping cold, away from any bed.
 */
export function lostRest(ctx: WastesContext, w: WastesWorld): string | null {
  if (squatting(ctx, w)) return 'the crew is squatting';
  const v = partyVehicle(w);
  if (v && onFoot(w)) return v.hp === 0 ? 'the party’s vehicle is disabled' : null;
  if (onFoot(w)) {
    const site = siteHere(ctx, w);
    return site && site.kind !== 'crawl' ? null : 'the camp is cold';
  }
  return w.rig.hp === 0 ? 'the rig is wrecked' : null;
}

export interface DayOptions {
  /** The party's healing and a point of Strain back; by default unless lostRest says otherwise. */
  rest?: boolean;
  /** The night's work on the rig, from the camp's rig job. */
  rigWork?: RigWork | undefined;
}

/**
 * A day ends at the rig: the living heal (2.5.3), living costs and cyber upkeep come due
 * (care.ts), the techs keep up the rig's mods and the gear's (2.8.3), drones recharge, and the
 * crew works on the rig (road.ts).
 */
export function passDay(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  options: DayOptions = {},
): void {
  const { away } = w;
  const rest = options.rest ?? lostRest(ctx, w) === null;
  // The night's shifts worsen an infection too (Sam's call, 8f2).
  worsen(ctx, w, w.steps, ctx.content.travel.stepsPerDay);
  if (w.over) return;
  w.day += 1;
  w.steps = 0;
  // A night is longer than any mod's rest.
  restMods(w, Infinity);
  // A parked rig has a night of its own, and those with it rest or don't by it.
  const rigRest = away ? rigNight(ctx, w, away, rng) : rest;
  // With the party lost as the night began, those at the rig are all there is.
  if (away && !w.away) faceRigFoes(w, away);
  const rested = (id: string) => (away && withRig(w, id) ? rigRest : rest);
  // 2.5.3: the Frail don't heal naturally; Refulgent Vitality heals twice as much (6.3.1.1).
  w.crew = w.crew.map((o) => {
    if (!rested(o.id) || w.frail.some((f) => f.id === o.id)) return o;
    // A troll's Fast healing (8f1) does the same, and the two don't add up.
    const fast =
      hasArt(ctx.data, o, 'refulgent-vitality', ctx.rules.mods) ||
      hasTrait(ctx.rules, o, 'fast-healing');
    const healed = naturalHealing(o.level) * (fast ? VITALITY_HEALING : 1);
    return { ...o, hp: Math.min(o.maxHp, o.hp + healed) };
  });
  restPassengers(ctx, w, (p) => (away && ridesWithRig(w, p) ? rigRest : rest));
  dailyCare(ctx, w, rng);
  // Before Access and Effort, which a lapsed cyber mod lowers.
  upkeep(ctx, w);
  refreshAccess(ctx, w);
  morningMagic(ctx, w, rested);
  w.dronesFlown = [];
  w.scouted = {};
  w.scoutedGroups = {};
  repairRig(ctx, w, options.rigWork);
}
