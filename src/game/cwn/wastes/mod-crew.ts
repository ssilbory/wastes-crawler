// Who in the crew can build a mod, and at what price (vendor/cwn-srd/ 2.8.2, and 1.6.1 Tinker).
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { canBuildMod, modBill, type ModBill, type ModNeeds } from '../../../rules/cwn/mods.ts';
import { modTech } from '../gear-mods.ts';
import { pack, present } from './party.ts';
import { addLog } from './world.ts';

export interface ModCrew {
  /** Those with every skill the mod needs. */
  techs: Operator[];
  /** Someone else aboard with Fix-0 halves the time (2.8.2). */
  assistant: boolean;
  /** The price with the best Tinker among the techs building it (1.6.1). */
  bill: ModBill;
}

export function modCrew(w: WastesWorld, needs: ModNeeds, price: ModBill): ModCrew {
  const crew = present(w);
  const techs = crew.filter((o) => canBuildMod(modTech(o), needs));
  return {
    techs,
    assistant: techs.length > 0 && crew.filter((o) => o.skills.fix !== undefined).length > 1,
    bill: modBill(price, Math.max(0, ...techs.map((o) => modTech(o).tinker))),
  };
}

/** Who works on which mod, without picks for projects that are over: a serial can be used again. */
export const livePicks = (
  w: WastesWorld,
  picks: WastesWorld['modWork'] = w.modWork,
): WastesWorld['modWork'] =>
  Object.fromEntries(
    Object.entries(picks).filter(([, serial]) => w.modProjects.some((p) => p.serial === serial)),
  );

/** "Fix-2 and Drive-1": the skills a mod needs, in words. */
export const needsText = (n: ModNeeds): string =>
  [
    `Fix-${n.fix}`,
    ...(n.drive === undefined ? [] : [`Drive-${n.drive}`]),
    ...(n.heal === undefined ? [] : [`Heal-${n.heal}`]),
  ].join(' and ');

/** Why the crew can't start a mod for want of a tech or special components, or null. */
export function crewProblem(w: WastesWorld, needs: ModNeeds, crew: ModCrew): string | null {
  if (crew.techs.length === 0) return `needs a tech with ${needsText(needs)}`;
  const { components } = crew.bill;
  return pack(w).components < components ? `needs ${components} special components` : null;
}

/** Says, after a build's days, that none of those who began it can finish it; true if so. */
export function unfinished(
  w: WastesWorld,
  began: readonly Operator[],
  needs: ModNeeds,
  name: string,
): boolean {
  const ids = began.map((o) => o.id);
  if (w.crew.some((o) => ids.includes(o.id) && canBuildMod(modTech(o), needs))) return false;
  addLog(w, `Day ${w.day}. No one is left who can finish ${name}.`);
  return true;
}

/** ", saving 2 special components": what stripping or calling off a mod gives back, in words. */
export const savedText = (n: number): string =>
  n > 0 ? `, saving ${n} special component${n > 1 ? 's' : ''}` : '';
