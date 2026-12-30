// The vehicles that take mods (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.0, 3.9.4): the
// rig and each kept vehicle, named by a ref, with what they share: hit points, fuel, and mods with
// their upkeep (docs/rules-adaptation.md, Chrome Wastes: Rig mods, Kept vehicles).
import type { FleetVehicle, Vehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { ITEM_FAILS_AFTER_DAYS } from '../../../rules/cwn/mods.ts';
import { vehicleStats, type VehicleStats } from '../vehicles.ts';
import { party, rigCrew } from './party.ts';
import type { WastesContext } from './world.ts';

/** The rig, or a kept vehicle by its uid. */
export type VehicleRef = 'rig' | string;

/** What the rig and a kept vehicle share: hit points, fuel, and mods with their upkeep. */
export type ModHost = Pick<
  FleetVehicle,
  'hp' | 'fuel' | 'mods' | 'factory' | 'backlog' | 'paid' | 'seq' | 'ace'
>;

/** A vehicle's chassis, fittings, and mounted guns. */
export type Loadout = { model: string; fittings: string[]; weapons: string[] };

/** What can be changed on a vehicle: its fittings, guns, and mods. */
export type Fit = Loadout & { mods: string[] };

type Kept = Pick<WastesWorld, 'fleet'>;

/** A kept vehicle by ref, or null for the rig or one the crew no longer has. */
export const keptVehicle = (w: Kept, ref: VehicleRef): FleetVehicle | null =>
  ref === 'rig' ? null : (w.fleet.find((v) => v.uid === ref) ?? null);

/** Whether the crew has this vehicle. */
export const hasVehicle = (w: Kept, ref: VehicleRef): boolean =>
  ref === 'rig' || keptVehicle(w, ref) !== null;

function kept(w: Kept | undefined, ref: VehicleRef): FleetVehicle {
  const v = w ? keptVehicle(w, ref) : null;
  if (!v) throw new Error(`the crew has no vehicle ${ref}`);
  return v;
}

/** The rig's or a kept vehicle's hit points, fuel, and mods. */
export const hostOf = (w: Pick<WastesWorld, 'fleet' | 'rig'>, ref: VehicleRef): ModHost =>
  ref === 'rig' ? w.rig : kept(w, ref);

/** A vehicle's SRD model; stolen ones are checked against the SRD's vehicles. */
export const modelOf = (ctx: WastesContext, v: Pick<FleetVehicle, 'model'>): Vehicle =>
  ctx.data.vehicles.find((x) => x.id === v.model) as Vehicle;

/** A vehicle's name mid-sentence: "car", but "APC". */
export const midSentence = (name: string): string =>
  name === name.toUpperCase() ? name : name.toLowerCase();

/** A kept vehicle's name mid-sentence: "the car". */
export const theVehicle = (ctx: WastesContext, v: Pick<FleetVehicle, 'model'>): string =>
  `the ${midSentence(modelOf(ctx, v).name)}`;

/** A kept vehicle's name, numbered when the crew has more of its model: "Car 2". */
export function numberedName(ctx: WastesContext, w: Kept, v: FleetVehicle): string {
  const same = w.fleet.filter((x) => x.model === v.model);
  const { name } = modelOf(ctx, v);
  return same.length > 1 ? `${name} ${same.indexOf(v) + 1}` : name;
}

/** A vehicle's name mid-sentence: "the rig", "the car", or "Car 2" when there are more of them. */
export function hostName(ctx: WastesContext, w: Kept, ref: VehicleRef): string {
  if (ref === 'rig') return 'the rig';
  const v = kept(w, ref);
  const name = numberedName(ctx, w, v);
  return name === modelOf(ctx, v).name ? theVehicle(ctx, v) : name;
}

/** The rig as the crew built it, or the stock rig (Sam's call, 9c); a kept vehicle as it is. */
export function loadoutOf(
  ctx: WastesContext,
  w: WastesWorld | undefined,
  ref: VehicleRef = 'rig',
): Loadout {
  if (ref !== 'rig') {
    const { model, fittings, weapons } = kept(w, ref);
    return { model, fittings, weapons };
  }
  const stock = ctx.rules.vehicles.rig;
  return w?.rig.design ?? { model: stock.model, fittings: stock.fittings, weapons: stock.weapons };
}

/** Gives a vehicle these fittings and guns, on its own chassis: the stock rig gets its own design. */
export function setLoadout(
  ctx: WastesContext,
  w: WastesWorld,
  ref: VehicleRef,
  to: Pick<Loadout, 'fittings' | 'weapons'>,
): void {
  const own = { fittings: [...to.fittings], weapons: [...to.weapons] };
  if (ref === 'rig') w.rig.design = { model: loadoutOf(ctx, w).model, ...own };
  else Object.assign(kept(w, ref), own);
}

/**
 * Where a vehicle's factory mods sit in its mods: each at the first place its id isn't taken. A
 * factory id the mods no longer hold has no place.
 */
export function factorySlotsOf(h: Pick<ModHost, 'factory' | 'mods'>): Set<number> {
  const slots = new Set<number>();
  for (const id of h.factory) {
    const at = h.mods.findIndex((m, i) => m === id && !slots.has(i));
    if (at >= 0) slots.add(at);
  }
  return slots;
}

/** Every mod on a vehicle, working or not, Ace Driver 2's free one last (1.6.1). */
export const fittedOf = (h: Pick<ModHost, 'ace' | 'mods'>): string[] => [
  ...h.mods,
  ...(h.ace ? [h.ace.mod] : []),
];

/**
 * A vehicle as it stands, every fitted mod counted: one out of upkeep still takes and gives its Mass
 * and Power (Refits).
 */
export const fitOf = (ctx: WastesContext, w: WastesWorld, ref: VehicleRef): Fit => ({
  ...loadoutOf(ctx, w, ref),
  mods: fittedOf(hostOf(w, ref)),
});

/** The numbers of a vehicle fitted out like this. */
export const fitStats = (ctx: WastesContext, fit: Fit): VehicleStats =>
  vehicleStats(ctx.data, ctx.rules.vehicles, fit);

/** 2.8.3: a mod a week without upkeep stops the vehicle it's on. */
export const brokenDownOf = (h: Pick<ModHost, 'backlog'>): boolean =>
  Object.values(h.backlog).some((d) => d >= ITEM_FAILS_AFTER_DAYS);

/** Whether a kept vehicle runs under its own power: someone at the wheel, and not broken down. */
export const driven = (v: FleetVehicle): boolean => v.driver !== null && !brokenDownOf(v);

/** Who rides in a kept vehicle: its driver and riders, and no one while it's towed. */
export const ridersOf = (v: FleetVehicle): string[] =>
  driven(v) ? [v.driver as string, ...v.riders] : [];

/**
 * The operators aboard a vehicle, by id: in the rig, those with it but in no kept vehicle's seat;
 * in a party's vehicle, the party; in another kept vehicle, its driver and riders.
 */
export function aboardOf(w: WastesWorld, ref: VehicleRef): string[] {
  if (ref === w.away?.vehicle) return party(w).map((o) => o.id);
  if (ref !== 'rig') return ridersOf(kept(w, ref));
  const seated = new Set(w.fleet.filter((v) => v.uid !== w.away?.vehicle).flatMap(ridersOf));
  return rigCrew(w).flatMap((o) => (seated.has(o.id) ? [] : [o.id]));
}

/**
 * A vehicle's mods that work (2.8.3): factory mods, the rest unless their id is backlogged, and
 * Ace Driver 2's free one while its driver is aboard (1.6.1; Sam's call). The backlog names built
 * mods only, so a factory copy of a backlogged id still works.
 */
export function workingOf(
  w: WastesWorld,
  ref: VehicleRef,
  aboard: readonly string[] = aboardOf(w, ref),
): string[] {
  const h = hostOf(w, ref);
  const factory = factorySlotsOf(h);
  const built = h.mods.filter((m, i) => factory.has(i) || !(m in h.backlog));
  return h.ace && aboard.includes(h.ace.driver) ? [...built, h.ace.mod] : built;
}

/** A vehicle's numbers: as built, or with a game's working mods, or with the `mods` given. */
export const hostStats = (
  ctx: WastesContext,
  w?: WastesWorld,
  ref: VehicleRef = 'rig',
  mods: string[] = w ? workingOf(w, ref) : [],
): VehicleStats => vehicleStats(ctx.data, ctx.rules.vehicles, { ...loadoutOf(ctx, w, ref), mods });

/** How many a vehicle seats with these operators aboard, whose Ace Driver works its free mod. */
export const seatsWith = (
  ctx: WastesContext,
  w: WastesWorld,
  ref: VehicleRef,
  aboard: readonly string[],
): number => hostStats(ctx, w, ref, workingOf(w, ref, aboard)).crew;

/** Fuel units a day of driving burns: a tank for a vehicle its size (Sam's call, Fuel). */
export const dailyOf = (ctx: WastesContext, w?: WastesWorld, ref: VehicleRef = 'rig'): number =>
  ctx.content.fuel.tankUnits[modelOf(ctx, loadoutOf(ctx, w, ref)).size];

/** A vehicle's tank: a day of driving, or three with Supplementary Tanks (3.9.4). */
export const tankOf = (
  ctx: WastesContext,
  w?: WastesWorld,
  ref: VehicleRef = 'rig',
  mods?: string[],
): number => dailyOf(ctx, w, ref) * hostStats(ctx, w, ref, mods).tankDays;

/** The tank as built, every fitted mod counted: one out of upkeep still holds what it held. */
export const fittedTankOf = (ctx: WastesContext, w: WastesWorld, ref: VehicleRef): number =>
  tankOf(ctx, w, ref, fittedOf(hostOf(w, ref)));
