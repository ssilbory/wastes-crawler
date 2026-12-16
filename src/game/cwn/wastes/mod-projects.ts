// Weapon and armor mods built at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Gear
// mods, Camp; vendor/cwn-srd/ 2.8.2): paid for when started, then worked on night by night as a
// camp job with the rig's Tool Rack. The weapon or armor stays in use in the meantime.
import type { ModProject, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { canBuildMod, stripRefund } from '../../../rules/cwn/mods.ts';
import { modTech, playedMods, type PlayedMod } from '../gear-mods.ts';
import { atCamp, gearOffers, NO_WORKPLACE, payForMod, rentHere } from './gear-build.ts';
import { livePicks, needsText, savedText } from './mod-crew.ts';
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
import { elsewhere, pack } from './party.ts';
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

/**
 * Who works on which project tonight: each their own pick, then a tech for every project that has
 * none if the crew has enough who could build them, then the rest helping where one works alone.
 */
export function modTeams(
  workers: readonly Operator[],
  open: readonly OpenProject[],
  picks: WastesWorld['modWork'],
): Map<string, OpenProject> {
  const able = workers.filter(canHelp);
  const on = new Map<string, OpenProject>();
  const put = (o: Operator, p: OpenProject | undefined) => p && on.set(o.id, p);
  for (const o of able)
    put(
      o,
      open.find((p) => p.project.serial === picks[o.id]),
    );
  const free = able.filter((o) => !on.has(o.id));
  const team = (p: OpenProject) => able.filter((o) => on.get(o.id) === p);
  const led = (p: OpenProject) => team(p).some((o) => canLead(o, p));
  // A tech already on one project moves to this one only if another can take theirs.
  const staff = (p: OpenProject, tried: Set<string>): boolean =>
    free.some((o) => {
      if (tried.has(o.id) || !canLead(o, p)) return false;
      tried.add(o.id);
      const was = on.get(o.id);
      if (was && !staff(was, tried)) return false;
      on.set(o.id, p);
      return true;
    });
  for (const p of open) if (!led(p)) staff(p, new Set());
  for (const o of free.filter((x) => !on.has(x.id)))
    put(o, open.find((p) => led(p) && team(p).length === 1) ?? open[0]);
  return on;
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
  pack(w).components -= offer.components;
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
  w.modWork = livePicks(w);
}

/** Calls a project off: the weapon or armor is as it was, and half the components come back. */
export function cancelProject(ctx: WastesContext, w: WastesWorld, serial: string): string | null {
  const why = busy(w);
  if (why) return why;
  const p = openProjects(ctx, w).find((x) => x.project.serial === serial);
  if (!p) return 'no such project';
  const gone = elsewhere(w, p.gear.place.owner);
  if (gone) return gone;
  const back = stripRefund(p.project.paid);
  pack(w).components += back;
  close(w, serial);
  rejoinStack(w, serial);
  addLog(
    w,
    `The crew calls off ${p.mod.name} on ${p.gear.owner}'s ${p.gear.target.item.name}${savedText(back)}.`,
  );
  return null;
}

/**
 * Ends the projects in a loaded save that the content no longer has a mod or item for, so nothing
 * is stuck on the bench: all the components paid come back, unless the item itself is gone.
 */
export function dropLostProjects(ctx: WastesContext, w: WastesWorld): void {
  const open = new Set(openProjects(ctx, w).map((p) => p.project));
  for (const p of w.modProjects.filter((x) => !open.has(x))) {
    const held = w.crew.some((o) => o.inventory.some((i) => i.serial === p.serial));
    const back = held ? p.paid : 0;
    w.stash.components += back;
    close(w, p.serial);
    rejoinStack(w, p.serial);
    addLog(w, `Mod work that can’t be finished is called off${savedText(back)}.`);
  }
}

/**
 * A night of the mod job: each project with a tech on it who can build it moves on a night, or two
 * with someone of Fix-0 helping (2.8.2), and goes on when its nights are done.
 */
export function modNight(ctx: WastesContext, w: WastesWorld, workers: readonly Operator[]): void {
  const open = openProjects(ctx, w);
  const teams = modTeams(workers, open, w.modWork);
  if (teams.size === 0) return;
  if (rentHere(ctx, w, 'weapon') === null) {
    addLog(w, `No mod work tonight: ${NO_WORKPLACE.weapon}.`);
    return;
  }
  for (const p of open) {
    const hands = workers.filter((o) => teams.get(o.id) === p);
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
