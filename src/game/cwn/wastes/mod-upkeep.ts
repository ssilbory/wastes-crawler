// Who keeps up which mods (vendor/cwn-srd/ 2.8.3 Maintaining Mods, 1.6.1 Tinker): the rig's, the kept
// vehicles', and the crew's gear mods share the techs, the newest going without when there are too
// many (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Gear mods, Mod upkeep).
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  canBuildMod,
  maintenanceScore,
  modFix,
  type ModNeeds,
  type ModTech,
} from '../../../rules/cwn/mods.ts';
import { modTech, playedMods } from '../gear-mods.ts';
import { operatorSheet } from '../sheet.ts';
import { modsOf } from '../vehicle-mods.ts';
import { crewGear, type GearPlace } from './modded-gear.ts';
import { party, rigCrew, withRig } from './party.ts';
import { factorySlotsOf, hostName, hostOf, type VehicleRef } from './chassis.ts';
import type { WastesContext } from './world.ts';

/** A mod that needs upkeep: one built onto a vehicle, or fitted to the crew's gear. */
export interface UpkeepMod {
  name: string;
  /** "the rig", "the car", or "Ana's Rifle". */
  on: string;
  /** The vehicle it's on, or null for gear. */
  vehicle: VehicleRef | null;
  /** The piece of gear it's on, or null for a vehicle; and its slot there. */
  place: GearPlace | null;
  slot: number;
  /** Null for a mod the data doesn't know: no one can keep it up. */
  needs: ModNeeds | null;
  seq: number;
  /** Days without upkeep so far. */
  days: number;
  /** The operator who keeps it up, or null. */
  tech: string | null;
}

export interface UpkeepTech {
  id: string;
  name: string;
  capacity: number;
  used: number;
}

interface Keeper {
  id: string;
  skills: ModTech;
  capacity: number;
  held: UpkeepMod[];
}

/** A vehicle's built mods that need upkeep: all but its factory ones. */
function vehicleMods(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): UpkeepMod[] {
  const h = hostOf(w, ref);
  const factory = factorySlotsOf(h);
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  const on = hostName(ctx, w, ref);
  return h.mods.flatMap((id, slot): UpkeepMod[] => {
    if (factory.has(slot)) return [];
    const needs = all.find((m) => m.id === id) ?? null;
    const seq = h.seq?.[slot] ?? 0;
    const days = h.backlog[id] ?? 0;
    const name = needs?.name ?? id;
    return [{ name, on, vehicle: ref, place: null, slot, needs, seq, days, tech: null }];
  });
}

/**
 * Every mod that needs upkeep, oldest first: vehicle mods from before gear mods count as oldest,
 * the rig's before the kept vehicles'.
 */
function needingUpkeep(ctx: WastesContext, w: WastesWorld): UpkeepMod[] {
  const refs = ['rig', ...w.fleet.map((v) => v.uid)];
  const vehicles = refs.flatMap((ref) => vehicleMods(ctx, w, ref));
  const gear = crewGear(ctx, w)
    .filter((g) => !g.wrecked)
    .flatMap(({ place, owner, target }) =>
      target.mods.map((m, slot): UpkeepMod => {
        const played = playedMods(ctx.data, ctx.rules.mods, place.kind).find((p) => p.id === m.id);
        return {
          name: played?.name ?? m.id,
          on: `${owner}'s ${target.item.name}`,
          vehicle: null,
          place,
          slot,
          needs: played?.needs ?? null,
          seq: m.seq ?? 0,
          days: m.days ?? 0,
          tech: null,
        };
      }),
    );
  return [...vehicles, ...gear].sort((a, b) => a.seq - b.seq);
}

const canKeep = (k: Keeper, m: UpkeepMod): boolean =>
  m.needs !== null && canBuildMod(k.skills, m.needs);

/** Moves one of a full tech's mods to another, so an older mod isn't lost for want of a swap. */
function makeRoom(m: UpkeepMod, keepers: readonly Keeper[], tried: Set<Keeper>): Keeper | null {
  for (const k of keepers.filter((x) => canKeep(x, m))) {
    if (tried.has(k)) continue;
    if (k.held.length < k.capacity) return k;
    tried.add(k);
    for (const other of k.held) {
      const to = makeRoom(other, keepers, tried);
      if (!to) continue;
      k.held = k.held.filter((x) => x !== other);
      to.held.push(other);
      return k;
    }
  }
  return null;
}

/**
 * One group's upkeep: each mod, oldest first, goes to the least-capable tech who could build it, so
 * specialists stay free, swapping mods between techs to fit one more. Vehicles with no gear mods
 * aboard keeps its own order: the first such tech in the crew with room.
 */
function keepUp(
  ctx: WastesContext,
  crew: readonly Operator[],
  mods: readonly UpkeepMod[],
): UpkeepTech[] {
  const keepers = crew.map((o): Keeper => {
    const { int, con } = operatorSheet(ctx.data, ctx.rules, o).modifiers;
    const skills = modTech(o);
    const capacity = maintenanceScore(int, con, skills.fix, skills.tinker);
    return { id: o.id, skills, capacity, held: [] };
  });
  const pooled = mods.some((m) => m.place !== null);
  const reach = (k: Keeper) => mods.filter((m) => canKeep(k, m)).length;
  const level = (k: Keeper) => modFix(k.skills.fix, k.skills.tinker) as number;
  const order = pooled
    ? keepers
        .filter((k) => k.capacity > 0)
        .sort((a, b) => reach(a) - reach(b) || level(a) - level(b))
    : keepers;
  for (const m of mods) {
    const open = order.find((k) => canKeep(k, m) && k.held.length < k.capacity);
    const to = open ?? (pooled ? makeRoom(m, order, new Set()) : null);
    to?.held.push(m);
  }
  for (const k of keepers) for (const m of k.held) m.tech = k.id;
  return keepers.flatMap((k, i) => {
    const { id, name } = crew[i] as Operator;
    return k.skills.fix === null ? [] : [{ id, name, capacity: k.capacity, used: k.held.length }];
  });
}

/**
 * Tonight's upkeep, and the techs who do it. With the crew split, the party's vehicle is kept up by
 * the party, the rig and the other kept vehicles by those with the rig, and each group's gear by
 * its own techs.
 */
export function upkeepPlan(
  ctx: WastesContext,
  w: WastesWorld,
): { mods: UpkeepMod[]; techs: UpkeepTech[] } {
  const mods = needingUpkeep(ctx, w);
  if (!w.away) return { mods, techs: keepUp(ctx, w.crew, mods) };
  const { away } = w;
  const atRig = (m: UpkeepMod) =>
    m.place ? withRig(w, m.place.owner) : m.vehicle !== away.vehicle;
  return {
    mods,
    techs: [
      ...keepUp(ctx, rigCrew(w), mods.filter(atRig)),
      ...keepUp(
        ctx,
        party(w),
        mods.filter((m) => !atRig(m)),
      ),
    ],
  };
}
