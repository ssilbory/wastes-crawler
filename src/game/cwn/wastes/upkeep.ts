// Keeping up the rig's mods (vendor/cwn-srd/ 2.8.3 Maintaining Mods, 3.9.4 Vehicle Mods): each tech
// keeps up as many mods as their maintenance score allows, and only mods they could build.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  canBuildMod,
  maintenanceScore,
  VEHICLE_FAILS_AFTER_DAYS,
} from '../../../rules/cwn/mods.ts';
import { operatorSheet } from '../sheet.ts';
import { modsOf } from '../vehicle-mods.ts';
import { addLog, type WastesContext } from './world.ts';

const skill = (o: WastesWorld['crew'][number], id: string) => o.skills[id] ?? null;

/** Where the rig's factory mods sit in its mods: each at the first place its id isn't taken. */
export function factorySlots(w: WastesWorld): Set<number> {
  const slots = new Set<number>();
  for (const id of w.rig.factory)
    slots.add(w.rig.mods.findIndex((m, i) => m === id && !slots.has(i)));
  return slots;
}

/**
 * Which of the rig's mods the crew can keep up, in the order they went on. Factory mods need no
 * upkeep and take no tech's time (Sam's call, 2026-12-09).
 */
export function keptUp(ctx: WastesContext, w: WastesWorld): Set<string> {
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  const room = new Map(
    w.crew.map((o) => {
      const m = operatorSheet(ctx.data, ctx.rules, o).modifiers;
      return [o.id, maintenanceScore(m.int, m.con, skill(o, 'fix'))];
    }),
  );
  const kept = new Set<string>();
  const factory = factorySlots(w);
  w.rig.mods.forEach((id, i) => {
    if (factory.has(i)) {
      kept.add(`${i}`);
      return;
    }
    const mod = all.find((m) => m.id === id);
    const tech = mod
      ? w.crew.find(
          (o) =>
            (room.get(o.id) as number) > 0 && canBuildMod(skill(o, 'fix'), skill(o, 'drive'), mod),
        )
      : undefined;
    if (!tech) return;
    room.set(tech.id, (room.get(tech.id) as number) - 1);
    kept.add(`${i}`);
  });
  return kept;
}

/**
 * A day's upkeep: kept-up mods clear their backlog (an hour's work); the rest go another day
 * without, and stop working (2.8.3).
 */
export function upkeep(ctx: WastesContext, w: WastesWorld): void {
  const kept = keptUp(ctx, w);
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  const backlog: Record<string, number> = {};
  w.rig.mods.forEach((id, i) => {
    if (kept.has(`${i}`)) return;
    backlog[id] = (w.rig.backlog[id] ?? 0) + 1;
    const name = all.find((m) => m.id === id)?.name ?? id;
    if (backlog[id] === 1) addLog(w, `No one can keep up the rig's ${name}; it stops working.`);
  });
  w.rig.backlog = backlog;
}

/** 2.8.3: a mod a week without upkeep stops the vehicle it's on. */
export const brokenDown = (w: WastesWorld): boolean =>
  Object.values(w.rig.backlog).some((d) => d >= VEHICLE_FAILS_AFTER_DAYS);
