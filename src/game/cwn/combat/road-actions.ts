// What people aboard a vehicle can do in a road fight (vendor/cwn-srd/ 2.4.8, 3.9.3): fire a
// mounted gun or reload it, ram or drive for range (the driver's stunts, driving.ts), or climb out.
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, isUp } from './attack.ts';
import { hasWorkingVehicle } from './harm.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';
import { ram } from './vehicles.ts';
import { stalled } from './possession.ts';
import { drive, driveWhyNot, escape, gapTo, moveForRange, type RoadBand } from './driving.ts';

export type RoadAction =
  | { kind: 'fire-mount'; actor: string; mount: number; target: string }
  | { kind: 'ram'; actor: string; target: string }
  | { kind: 'drive'; actor: string; target: string; toward: boolean }
  | { kind: 'set-range'; actor: string; target: string; band: RoadBand }
  | { kind: 'reload-mount'; actor: string; mount: number }
  | { kind: 'bail-out'; actor: string };

const ROAD = ['fire-mount', 'reload-mount', 'ram', 'drive', 'set-range', 'bail-out'];
export const isRoadAction = (a: { kind: string }): a is RoadAction => ROAD.includes(a.kind);

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);

export function canRunOver(b: Battle, target: Combatant): boolean {
  return (
    !target.aboard &&
    target.droneMove?.mode !== 'fly' &&
    target.spirit?.form !== 'spirit' &&
    !target.spirit?.powers.includes('iron-eidolon') &&
    !hasWorkingVehicle(b, target.side)
  );
}

/** A passenger reloads a mounted gun from their own rounds, as a Main action (3.4.2). */
function reloadProblem(actor: Combatant, gun: CombatWeapon | undefined): string | null {
  if (actor.driving) return 'the driver is busy driving';
  if (actor.mainUsed) return 'the Main action is spent';
  if (!gun || gun.magazine === null || gun.loaded === gun.magazine) return 'nothing to reload';
  return actor.spareRounds === 0 ? 'no spare rounds' : null;
}

/** Why a road action can't be taken by a combatant whose turn it is, or null. */
export function roadWhyNot(b: Battle, actor: Combatant, a: RoadAction): string | null {
  const vehicle = actor.aboard ? get(b, actor.aboard) : undefined;
  if (!vehicle || !isUp(vehicle)) return 'not aboard a vehicle';
  if (a.kind === 'bail-out') return actor.moveUsed ? 'the Move action is spent' : null;
  if (a.kind === 'reload-mount') return reloadProblem(actor, vehicle.weapons[a.mount]);
  const target = get(b, a.target);
  if (!target || target.side === actor.side || !isUp(target)) return 'no such target';
  if (a.kind === 'ram' || a.kind === 'drive' || a.kind === 'set-range') {
    if (!actor.driving) return 'only the driver can do that';
    // A hexed engine can't ram or race (8g).
    if (stalled(b, vehicle)) return 'the engine has stalled';
    const opposed = hasWorkingVehicle(b, target.side);
    if (a.kind === 'set-range') {
      if (opposed) return 'an enemy vehicle can contest the maneuver';
      if (actor.rangeSet) return 'already changed range this turn';
      return gapTo(vehicle, target) === a.band ? 'already at that range' : null;
    }
    if (actor.stunt) return 'already pulled a stunt this turn';
    if (a.kind === 'drive' && !opposed)
      return !a.toward && vehicle.band === 'extreme' ? null : 'choose a range directly';
    if (a.kind === 'drive') return driveWhyNot(vehicle, target, a.toward);
    if (target.kind !== 'vehicle' && !canRunOver(b, target)) return 'can’t run over this target';
    return gapTo(vehicle, target) === 'close' ? null : 'ram from close range';
  }
  if (actor.driving) return 'the driver is busy driving';
  if (actor.mainUsed) return 'the Main action is spent';
  const gun = vehicle.weapons[a.mount];
  if (!gun) return 'no such gun';
  if (vehicle.mountsFired.includes(a.mount)) return 'that gun has fired this turn';
  const sighted = aim(b, actor, gun, target);
  return sighted.ok ? null : sighted.reason;
}

export function roadAct(b: Battle, rng: Rng, actor: Combatant, a: RoadAction): void {
  const vehicle = get(b, actor.aboard as string) as Combatant;
  switch (a.kind) {
    case 'bail-out':
      actor.moveUsed = true;
      actor.aboard = null;
      actor.driving = false;
      // On foot no farther than far (Driving for range).
      actor.band = vehicle.band === 'extreme' ? 'far' : vehicle.band;
      b.log.push(`${actor.name} climbs out of ${vehicle.name}.`);
      return;
    case 'reload-mount': {
      actor.mainUsed = true;
      const gun = vehicle.weapons[a.mount] as CombatWeapon;
      const want = (gun.magazine as number) - (gun.loaded as number);
      const got = actor.spareRounds === null ? want : Math.min(want, actor.spareRounds);
      if (actor.spareRounds !== null) actor.spareRounds -= got;
      gun.loaded = (gun.loaded as number) + got;
      b.log.push(`${actor.name} reloads ${vehicle.name}’s ${gun.name}.`);
      return;
    }
    case 'ram':
      actor.stunt = true;
      ram(b, rng, actor, get(b, a.target) as Combatant);
      return;
    case 'drive':
      actor.stunt = true;
      if (!hasWorkingVehicle(b, (get(b, a.target) as Combatant).side)) escape(b, vehicle);
      else drive(b, rng, actor, get(b, a.target) as Combatant, a.toward);
      return;
    case 'set-range': {
      actor.rangeSet = true;
      const target = get(b, a.target) as Combatant;
      moveForRange(b, vehicle, target, a.band);
      b.log.push(`${actor.name} drives to ${a.band} range from ${target.name}.`);
      return;
    }
    case 'fire-mount':
      actor.mainUsed = true;
      vehicle.mountsFired.push(a.mount);
      attack(
        b,
        rng,
        actor,
        vehicle.weapons[a.mount] as Combatant['weapons'][number],
        get(b, a.target) as Combatant,
      );
  }
}
