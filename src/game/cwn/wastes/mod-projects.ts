// Weapon and armor mods built at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Gear
// mods, Camp; vendor/cwn-srd/ 2.8.2): paid for when started, then worked on night by night as a
// camp job with the rig's Tool Rack. The weapon or armor stays in use in the meantime.
import type { ModProject, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { canBuildMod, stripRefund } from '../../../rules/cwn/mods.ts';
import { modTech, playedMods, type PlayedMod } from '../gear-mods.ts';
import { atCamp, gearOffers, NO_WORKPLACE, payForMod, rentHere } from './gear-build.ts';
import { needsText, savedText } from './mod-crew.ts';
import {
  crewGear,
  gearAt,
  nextSeq,
  rejoinStack,
  setMods,
  splitUnit,
  type GearLine,
  type GearPlace,
} from './modded-gear.ts';
import type { Payment } from './money.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** A project under way, with its mod and the weapon or armor it goes on. */
export interface OpenProject {
  project: ModProject;
  mod: PlayedMod;
  gear: GearLine;
}

export function openProjects(ctx: WastesContext, w: WastesWorld): OpenProject[] {
  const all = crewGear(ctx, w);
  return w.modProjects.flatMap((project) => {
    const gear = all.find((g) => g.serial === project.serial);
    const mods = gear ? playedMods(ctx.data, ctx.rules.mods, gear.target.kind) : [];
    const mod = mods.find((m) => m.id === project.mod);
    return gear && mod ? [{ project, mod, gear }] : [];
  });
}

/** Whether an operator has every skill to build a project's mod, rather than only help (2.8.2). */
export const canLead = (o: Operator, p: OpenProject): boolean =>
  canBuildMod(modTech(o), p.mod.needs);

/** Fix-0 is enough to help with a mod (2.8.2). */
export const canHelp = (o: Operator): boolean => o.skills.fix !== undefined;

/** The project an operator on the mod job works on: their pick, else one they can build. */
export function projectFor(
  o: Operator,
  open: readonly OpenProject[],
  picks: WastesWorld['modWork'],
): OpenProject | null {
  return (
    open.find((p) => p.project.serial === picks[o.id]) ??
    open.find((p) => canLead(o, p)) ??
    open[0] ??
    null
  );
}

/** Starts a mod on a carried weapon or armor: paid now, at the best Tinker's price. */
export function startProject(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  id: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  if (!atCamp(place.kind)) return 'only weapons and armor are worked on at camp';
  const gear = gearAt(ctx, w, place);
  const offer = gear && gearOffers(ctx, w, gear).find((o) => o.mod.id === id);
  if (!gear || !offer) return 'no such mod';
  if (offer.problem) return offer.problem;
  const unpaid = payForMod(ctx, w, offer.dollars, pay);
  if (unpaid) return unpaid;
  w.stash.components -= offer.components;
  const serial = splitUnit(w, place);
  w.modProjects = [...w.modProjects, { serial, mod: id, left: offer.days, paid: offer.components }];
  addLog(
    w,
    `The crew lays out ${offer.mod.name} for ${gear.owner}'s ${gear.target.item.name}: ${offer.days} nights' work, $${offer.dollars}.`,
  );
  return null;
}

function close(w: WastesWorld, serial: string): void {
  w.modProjects = w.modProjects.filter((p) => p.serial !== serial);
  w.modWork = Object.fromEntries(Object.entries(w.modWork).filter(([, s]) => s !== serial));
}

/** Calls a project off: the weapon or armor is as it was, and half the components come back. */
export function cancelProject(ctx: WastesContext, w: WastesWorld, serial: string): string | null {
  const why = busy(w);
  if (why) return why;
  const p = openProjects(ctx, w).find((x) => x.project.serial === serial);
  if (!p) return 'no such project';
  const back = stripRefund(p.project.paid);
  w.stash.components += back;
  close(w, serial);
  rejoinStack(w, serial);
  addLog(
    w,
    `The crew calls off ${p.mod.name} on ${p.gear.owner}'s ${p.gear.target.item.name}${savedText(back)}.`,
  );
  return null;
}

/**
 * A night of the mod job: each project with a tech on it who can build it moves on a night, or two
 * with someone of Fix-0 helping (2.8.2), and goes on when its nights are done.
 */
export function modNight(ctx: WastesContext, w: WastesWorld, workers: readonly Operator[]): void {
  const open = openProjects(ctx, w);
  const able = workers.filter(canHelp);
  if (open.length === 0 || able.length === 0) return;
  if (rentHere(ctx, w, 'weapon') === null) {
    addLog(w, `No mod work tonight: ${NO_WORKPLACE.weapon}.`);
    return;
  }
  const picks = new Map(able.map((o) => [o.id, projectFor(o, open, w.modWork)]));
  for (const p of open) {
    const hands = able.filter((o) => picks.get(o.id) === p);
    if (hands.length === 0) continue;
    const { serial, left, paid } = p.project;
    const names = hands.map((o) => o.name).join(' and ');
    const s = hands.length > 1 ? '' : 's';
    const on = `${p.mod.name} for ${p.gear.owner}'s ${p.gear.target.item.name}`;
    if (!hands.some((o) => canLead(o, p))) {
      addLog(w, `${names} can’t get on with ${on}: it needs ${needsText(p.mod.needs)}.`);
      continue;
    }
    const after = left - (hands.length > 1 ? 2 : 1);
    if (after > 0) {
      w.modProjects = w.modProjects.map((x) => (x.serial === serial ? { ...x, left: after } : x));
      addLog(w, `${names} work${s} on ${on}: ${after} night${after > 1 ? 's' : ''} to go.`);
      continue;
    }
    close(w, serial);
    const mod = { id: p.mod.id, seq: nextSeq(w), paid };
    setMods(w, p.gear.place, [...p.gear.target.mods, mod]);
    addLog(w, `${names} finish${s && 'es'} ${on}.`);
  }
}
