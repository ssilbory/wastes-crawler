// Driving for range in a road fight (Sam's calls, 2026-11-29, docs/rules-adaptation.md, Chrome
// Wastes: Driving for range). The SRD keeps vehicle movement abstract (vendor/cwn-srd/ 2.4.8); here
// a driver's stunt (2.4.8.4), made with the Main action spent at the wheel, closes in on a foe or
// pulls back from it, one band, on an opposed Dex/Drive check with each vehicle's Speed. Vehicles
// keep to close, far, and extreme; pulling back from extreme gets away.
import { distance, nearer, rangeModifier, step, type Band } from '../../../rules/cwn/bands.ts';
import type { Rng } from '../../../rules/rng.ts';
import { driverOf, isUp } from './attack.ts';
import { flee, hasWorkingVehicle } from './harm.ts';
import { stalled } from './possession.ts';
import type { Battle, Combatant } from './types.ts';
import { driveCheck } from './vehicles.ts';

/** The bands a vehicle can be in, nearest first. */
export type RoadBand = Exclude<Band, 'melee'>;
export const ROAD_BANDS: readonly RoadBand[] = ['close', 'far', 'extreme'];

/** Moves a vehicle to a band, with everyone aboard. */
export function moveVehicle(b: Battle, v: Combatant, band: Band): void {
  v.band = band;
  for (const c of b.combatants.filter((x) => x.aboard === v.id)) c.band = band;
}

/** How far a vehicle is from a foe. */
export const gapTo = (v: Combatant, target: Combatant): Band => distance(v.band, target.band);

/** Why a driver can't close in on (or pull back from) a target now, or null. */
export function driveWhyNot(v: Combatant, target: Combatant, toward: boolean): string | null {
  if (toward && gapTo(v, target) === 'close') return 'already at close range';
  return null;
}

/**
 * The stunt: the driver's check against the target's driver, who must be beaten; a target on
 * foot, or a vehicle with no one at the wheel, can't outdrive them. Closing in brings both to the
 * nearer band; pulling back takes the vehicle out a band, and from extreme, out of the fight.
 */
export function drive(
  b: Battle,
  rng: Rng,
  driver: Combatant,
  target: Combatant,
  toward: boolean,
): void {
  const mine = b.combatants.find((c) => c.id === driver.aboard) as Combatant;
  const theirs =
    target.kind === 'vehicle' ? driveCheck(b, rng, driverOf(b, target.id), target) : -Infinity;
  const ours = driveCheck(b, rng, driver, mine);
  if (ours <= theirs) {
    b.log.push(`${driver.name} ${toward ? 'can’t catch' : 'can’t shake'} ${target.name}.`);
    return;
  }
  const gap = gapTo(mine, target);
  if (!toward && mine.band === 'extreme') {
    escape(b, mine);
    return;
  }
  const band = step(gap, toward, 'close', 'extreme');
  moveForRange(b, mine, target, band);
  b.log.push(
    toward
      ? `${driver.name} closes in on ${target.name}: ${band} range.`
      : `${driver.name} pulls ${mine.name} back from ${target.name}: ${band} range.`,
  );
}

/** The selected foe comes into range along with the vehicle when it closes in. */
export function moveForRange(b: Battle, mine: Combatant, target: Combatant, band: Band): void {
  moveVehicle(b, mine, band);
  if (nearer(band, target.band)) {
    if (target.kind === 'vehicle') moveVehicle(b, target, band);
    else target.band = band;
  }
}

/**
 * A vehicle gets away with everyone aboard, unless a ladder boss is one of them. The crew has
 * escaped once none of its vehicles, and none of its operators, is left in the fight (Kept
 * vehicles).
 */
export function escape(b: Battle, v: Combatant): void {
  const aboard = b.combatants.filter((x) => x.aboard === v.id && isUp(x));
  const boss = aboard.find((x) => x.boss);
  if (boss) {
    b.log.push(`${boss.name} won’t run: ${v.name} stays in the fight.`);
    return;
  }
  for (const c of [v, ...aboard]) flee(c);
  if (v.side === 'party' && aboard.some((c) => c.kind === 'operator')) b.droveAway = true;
  // Crew still up outside the vehicles that left, on foot after a wreck, keep the fight going.
  const behind = b.combatants.some((c) => c.side === 'party' && c.kind === 'operator' && isUp(c));
  if (v.side === 'party') b.escaped = !hasWorkingVehicle(b, 'party') && !behind;
  b.log.push(`${v.name} gets away.`);
}

/** The crew's vehicles that can leave: running, and with one of the crew aboard. */
const exits = (b: Battle): Combatant[] =>
  b.combatants.filter(
    (v) =>
      v.side === 'party' &&
      v.kind === 'vehicle' &&
      isUp(v) &&
      !stalled(b, v) &&
      b.combatants.some((c) => c.kind === 'operator' && c.aboard === v.id && isUp(c)),
  );

/** The rig can leave when the vehicle fight gives way to a fight against foot foes. */
export function roadExit(b: Battle): Combatant | undefined {
  if (b.winner || b.turn !== 'party' || b.roadExitAnswered) return;
  if (hasWorkingVehicle(b, 'enemy')) return;
  if (!b.combatants.some((c) => c.kind === 'vehicle' && c.side === 'enemy')) return;
  if (!b.combatants.some((c) => c.side === 'enemy' && isUp(c))) return;
  return exits(b)[0];
}

/**
 * Sam's call, Wreck survivors: leave without a pursuer (CWN SRD 2.6.2), every running party vehicle
 * with one of the crew aboard, or fight on.
 */
export function answerRoadExit(b: Battle, leave: boolean): void {
  if (!roadExit(b)) return;
  const going = leave ? exits(b) : [];
  b.roadExitAnswered = true;
  for (const v of going) escape(b, v);
}

/** How well a vehicle's guns, mounted and in hand, do at a band: 2 a gun in range, 1 at -2. */
function gunScore(b: Battle, v: Combatant, band: Band): number {
  const riders = b.combatants.filter((c) => c.aboard === v.id && isUp(c) && !c.driving);
  const guns = [...v.weapons, ...riders.flatMap((r) => r.weapons.filter((w) => !w.melee))];
  return guns.reduce((s, w) => {
    const r = w.range ? rangeModifier(w.range, band) : { ok: false as const };
    return s + (r.ok ? (r.modifier === 0 ? 2 : 1) : 0);
  }, 0);
}

/**
 * Where a foe driver (or the crew's, on auto-resolve) wants to be (Sam's call): close to ram,
 * else the band its guns do best at, staying put on a tie, else the nearer.
 */
export function wantedGap(b: Battle, v: Combatant, now: Band, toRam: boolean): RoadBand {
  if (toRam) return 'close';
  const best = Math.max(...ROAD_BANDS.map((band) => gunScore(b, v, band)));
  const top = ROAD_BANDS.filter((band) => gunScore(b, v, band) === best);
  return top.find((band) => band === now) ?? (top[0] as RoadBand);
}
