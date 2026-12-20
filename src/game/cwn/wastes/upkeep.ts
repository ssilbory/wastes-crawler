// A day's upkeep of the crew's mods (vendor/cwn-srd/ 2.8.3 Maintaining Mods): those mod-upkeep.ts
// finds a tech for are kept up, and the rest go another day without, the vehicles' and gear's alike.
import type { FittedMod, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { ITEM_FAILS_AFTER_DAYS } from '../../../rules/cwn/mods.ts';
import { brokenDownOf, factorySlotsOf, hostOf, type VehicleRef } from './chassis.ts';
import { gearAt, setMods, type GearLine, type GearPlace } from './modded-gear.ts';
import { upkeepPlan, type UpkeepMod } from './mod-upkeep.ts';
import { addLog, type WastesContext } from './world.ts';

/**
 * Which of a vehicle's mods are kept up, by slot: those a tech has room for, and the factory mods,
 * which need no upkeep and take no tech's time (Sam's call, 2026-12-09).
 */
export function keptUp(ctx: WastesContext, w: WastesWorld, ref: VehicleRef = 'rig'): Set<string> {
  const kept = upkeepPlan(ctx, w).mods.filter((m) => m.vehicle === ref && m.tech !== null);
  return new Set([...factorySlotsOf(hostOf(w, ref)), ...kept.map((m) => m.slot)].map(String));
}

/** Says when a mod stops working, works again, or stops what it's on (2.8.3). */
function report(w: WastesWorld, m: UpkeepMod): void {
  const days = m.days + 1;
  if (m.tech) {
    if (m.days > 0) addLog(w, `${m.name} on ${m.on} is kept up again, and works.`);
  } else if (days === 1) addLog(w, `No one can keep up ${m.on}'s ${m.name}; it stops working.`);
  else if (days === ITEM_FAILS_AFTER_DAYS)
    addLog(w, `A week without upkeep on its ${m.name} stops ${m.on}.`);
}

/** Moves a piece of gear's mods on a day: the kept lose their days without, the rest gain one. */
function ageGear(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  mods: readonly UpkeepMod[],
): void {
  const { target } = gearAt(ctx, w, place) as GearLine;
  const aged = target.mods.map((m, slot): FittedMod => {
    const out = { ...m };
    delete out.days;
    const kept = mods.some((u) => u.place === place && u.slot === slot && u.tech !== null);
    return kept ? out : { ...out, days: (m.days ?? 0) + 1 };
  });
  setMods(w, place, aged);
}

/**
 * A day's upkeep: kept-up mods clear their backlog (an hour's work); the rest go another day
 * without, and stop working (2.8.3). A vehicle's built mods count in its backlog, the gear's on
 * the mods themselves.
 */
export function upkeep(ctx: WastesContext, w: WastesWorld): void {
  const { mods } = upkeepPlan(ctx, w);
  const short = mods.filter((m) => m.vehicle !== null && m.tech === null);
  // The backlog goes by id, so a kept copy of a mod doesn't work again while another goes without.
  const stillShort = (m: UpkeepMod) =>
    short.some((x) => x.vehicle === m.vehicle && x.name === m.name);
  for (const m of mods) if (!m.tech || !stillShort(m)) report(w, m);
  for (const ref of ['rig', ...w.fleet.map((v) => v.uid)]) {
    const h = hostOf(w, ref);
    const own = short.filter((m) => m.vehicle === ref);
    h.backlog = Object.fromEntries(own.map((m) => [h.mods[m.slot] as string, m.days + 1]));
  }
  const places = new Set(mods.flatMap((m) => (m.place ? [m.place] : [])));
  for (const place of places) ageGear(ctx, w, place, mods);
}

/** 2.8.3: a mod a week without upkeep stops the vehicle it's on. */
export const brokenDown = (w: WastesWorld, ref: VehicleRef = 'rig'): boolean =>
  brokenDownOf(hostOf(w, ref));

/** One of a vehicle's mods as the crew sees it: fitted at the factory, or its days without upkeep. */
export interface ModSlot {
  id: string;
  /** Came with the rig: needs no upkeep (Sam's call, 2026-12-09). */
  factory: boolean;
  /** Days without upkeep; null while kept up, and always for a factory mod. */
  days: number | null;
}

/** A vehicle's mods in the order they went on, a rebuilt copy of a factory mod not counted factory. */
export function modSlots(w: WastesWorld, ref: VehicleRef = 'rig'): ModSlot[] {
  const h = hostOf(w, ref);
  const factory = factorySlotsOf(h);
  return h.mods.map((id, i) => {
    const fitted = factory.has(i);
    return { id, factory: fitted, days: fitted ? null : (h.backlog[id] ?? null) };
  });
}
