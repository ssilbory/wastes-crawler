// Building and stripping the crew's gear mods (vendor/cwn-srd/ 2.8.2 Crafting Mods, 1.6.1 Tinker
// and Cyberdoc), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Gear mods): drones
// at a rented garage, cyber at a clinic, and weapons and armor at camp (mod-projects.ts).
import type { FittedMod, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  canBuildMod,
  cyberdocFreeMod,
  modBuildDays,
  stripRefund,
  type ModNeeds,
} from '../../../rules/cwn/mods.ts';
import type { Rng } from '../../../rules/rng.ts';
import { droneStats } from '../drones.ts';
import {
  focusLevel,
  listPrice,
  modMisfit,
  modTech,
  playedMods,
  type GearKind,
  type PlayedMod,
} from '../gear-mods.ts';
import { droneModEffects } from '../mod-effects.ts';
import { passDays } from './rig-fights.ts';
import { docHere } from './doc.ts';
import { garageHere } from './garage.ts';
import { crewProblem, modCrew, savedText, unfinished } from './mod-crew.ts';
import {
  gearAt,
  nextSeq,
  rejoinStack,
  setMods,
  type GearLine,
  type GearPlace,
} from './modded-gear.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, siteHere } from './sites.ts';
import { elsewhere, onFoot, pack, present } from './party.ts';
import { addLog, replaceOperator, rigStats, type WastesContext } from './world.ts';

/** A camp night's work is a quarter of a build day (Sam's call). */
export const NIGHTS_PER_BUILD_DAY = 4;

export const NO_WORKPLACE: Record<GearKind, string> = {
  weapon: 'it takes a working Tool Rack on the rig',
  armor: 'it takes a working Tool Rack on the rig',
  drone: 'there’s no garage here',
  cyber: 'there’s no clinic here',
};

/** Weapons and armor are built at camp, over nights; the rest in days at a rented workshop. */
export const atCamp = (kind: GearKind): boolean => kind === 'weapon' || kind === 'armor';

/** The day's rent where this kind of gear is worked on here (none at camp), or null for nowhere. */
export function rentHere(ctx: WastesContext, w: WastesWorld, kind: GearKind): number | null {
  if (kind === 'drone') return garageHere(ctx, w)?.rentPerDay ?? null;
  if (kind === 'cyber') return docHere(ctx, w)?.rentPerDay ?? null;
  return w.rig.hp > 0 && !onFoot(w) && rigStats(ctx, w).services.includes('tool-rack') ? 0 : null;
}

export interface GearOffer {
  mod: PlayedMod;
  /** The mod's price, plus the rent for the days it takes. */
  dollars: number;
  components: number;
  /** Days at the workshop, or nights of one tech's work at camp. */
  days: number;
  /** Why it can't be built for that price now, or null. */
  problem: string | null;
  /** A Cyberdoc 2 who could build it free, this once for the patient, for the rent alone. */
  free: { by: string; dollars: number } | null;
}

/** The cyberdoc who could build the patient's one free mod, if it's this one (1.6.1). */
const freeBuilder = (w: WastesWorld, patient: string, needs: ModNeeds): Operator | undefined =>
  present(w).find((o) =>
    cyberdocFreeMod(
      focusLevel(o, 'cyberdoc'),
      w.cyberdocMods.includes(patient),
      canBuildMod(modTech(o), needs),
    ),
  );

/**
 * The mods that could be built for a piece of gear, and what each would cost and take here. At a
 * workshop the crew works at nothing else, which halves the time, and so does an assistant; a
 * camp project counts only the nights (2.8.2, Sam's calls).
 */
export function gearOffers(ctx: WastesContext, w: WastesWorld, gear: GearLine): GearOffer[] {
  const { kind, item } = gear.target;
  const rent = rentHere(ctx, w, kind);
  const onBench = w.modProjects.some((p) => p.serial === gear.serial);
  return playedMods(ctx.data, ctx.rules.mods, kind).map((mod) => {
    // Only a weapon no one carries has no cost, and weapon mods have flat prices.
    const crew = modCrew(w, mod.needs, listPrice(mod, item.cost as number));
    const days = atCamp(kind)
      ? NIGHTS_PER_BUILD_DAY * modBuildDays(mod.needs, false, false)
      : modBuildDays(mod.needs, crew.assistant, true);
    const rented = (rent ?? 0) * days;
    let blocked = modMisfit(ctx.data, ctx.rules.mods, gear.target, mod.id);
    if (rent === null) blocked = NO_WORKPLACE[kind];
    else if (gear.wrecked) blocked = 'the drone is wrecked';
    else if (onBench) blocked = 'it’s already being worked on';
    const cyberdoc =
      kind === 'cyber' && !blocked ? freeBuilder(w, gear.place.owner, mod.needs) : undefined;
    return {
      mod,
      dollars: crew.bill.dollars + rented,
      components: crew.bill.components,
      days,
      problem: blocked ?? crewProblem(w, mod.needs, crew),
      free: cyberdoc ? { by: cyberdoc.name, dollars: rented } : null,
    };
  });
}

/** Pays for mod work: credits only where they're taken. */
export function payForMod(
  ctx: WastesContext,
  w: WastesWorld,
  dollars: number,
  pay: Payment,
): string | null {
  const site = siteHere(ctx, w);
  if (!site && pay === 'credits') return 'credits are no good out here';
  return (site && paymentProblem(site, pay)) ?? payFor(ctx, w, dollars, pay);
}

/** A drone's hit points when whole, a lapsed mod's counted: a lapse takes none away. */
function wholeHp(ctx: WastesContext, w: WastesWorld, { owner, at }: GearPlace): number {
  const o = w.crew.find((x) => x.id === owner) as Operator;
  const d = o.drones[at] as Operator['drones'][number];
  const mods = (d.mods ?? []).map(({ id }) => ({ id }));
  return droneStats(ctx.data, ctx.rules.drones, d, droneModEffects(ctx.rules.mods, mods)).hp;
}

/**
 * Changes a piece of gear's mods, a drone gaining or losing the hit points they give it: never its
 * last one, and a wreck stays a wreck. On its last, it gains none: refitting can't heal it.
 */
export function refit(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  mods: GearLine['target']['mods'],
): void {
  if (place.kind !== 'drone') return setMods(w, place, mods);
  const before = wholeHp(ctx, w, place);
  setMods(w, place, mods);
  const gained = wholeHp(ctx, w, place) - before;
  replaceOperator(w, place.owner, (o) => ({
    ...o,
    drones: o.drones.map((d, i) =>
      i === place.at && d.hp > 1 ? { ...d, hp: Math.max(1, d.hp + gained) } : d,
    ),
  }));
}

/**
 * Builds a mod into a drone at the garage here, or an implant at the clinic: paid, then the crew
 * waits out the days, and it goes on when they're done. `free` uses the patient's one free mod.
 */
export function buildGearMod(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  id: string,
  pay: Payment,
  rng: Rng,
  free = false,
): string | null {
  const why = busy(w) ?? elsewhere(w, place.owner);
  if (why) return why;
  if (atCamp(place.kind)) return 'weapons and armor are worked on at camp';
  const gear = gearAt(ctx, w, place);
  const offer = gear && gearOffers(ctx, w, gear).find((o) => o.mod.id === id);
  if (!gear || !offer) return 'no such mod';
  if (free && !offer.free) return offer.problem ?? 'no Cyberdoc can build that for free';
  if (!free && offer.problem) return offer.problem;
  const dollars = free ? (offer.free as { dollars: number }).dollars : offer.dollars;
  const paid = free ? 0 : offer.components;
  const unpaid = payForMod(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  pack(w).components -= paid;
  if (free) w.cyberdocMods = [...w.cyberdocMods, place.owner];
  const on = `${gear.owner}'s ${gear.target.item.name}`;
  addLog(w, `The crew builds ${offer.mod.name} into ${on}: ${offer.days} days, $${dollars}.`);
  const began = present(w);
  passDays(ctx, w, rng, offer.days);
  const now = gearAt(ctx, w, place);
  if (!now) {
    addLog(w, `Day ${w.day}. ${gear.owner} is gone, and the work with them.`);
    return null;
  }
  if (unfinished(w, began, offer.mod.needs, offer.mod.name)) return null;
  refit(ctx, w, place, [...now.target.mods, { id, seq: nextSeq(w), paid }]);
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/** Why a mod can't be stripped off a piece of gear now, or null. */
export function stripProblem(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  id: string,
): string | null {
  const why = busy(w) ?? elsewhere(w, place.owner);
  if (why) return why;
  const gear = gearAt(ctx, w, place);
  if (!gear?.target.mods.some((m) => m.id === id)) return 'it has no such mod';
  if (rentHere(ctx, w, place.kind) === null) return NO_WORKPLACE[place.kind];
  if (w.modProjects.some((p) => p.serial === gear.serial))
    return 'it’s being worked on: call that off';
  const needs = ctx.rules.mods.armor.find(
    (r) => r.requires === id && gear.target.mods.some((m) => m.id === r.id),
  );
  if (!needs) return null;
  const all = playedMods(ctx.data, ctx.rules.mods, place.kind);
  return `remove ${(all.find((m) => m.id === needs.id) as PlayedMod).name} first`;
}

/**
 * Strips a mod off a piece of gear where its kind is built: a day's work, giving back half the
 * special components paid for it, rounded up (2.8.2, Sam's call).
 */
export function stripGearMod(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  id: string,
  rng: Rng,
): string | null {
  const why = stripProblem(ctx, w, place, id);
  if (why) return why;
  const { owner, target, serial } = gearAt(ctx, w, place) as GearLine;
  const fitted = target.mods.find((m) => m.id === id) as FittedMod;
  const played = playedMods(ctx.data, ctx.rules.mods, place.kind).find((m) => m.id === id);
  refit(
    ctx,
    w,
    place,
    target.mods.filter((m) => m !== fitted),
  );
  if (serial) rejoinStack(w, serial);
  const back = stripRefund(fitted.paid ?? played?.components ?? 0);
  pack(w).components += back;
  addLog(
    w,
    `The crew spends the day stripping ${played?.name ?? id} off ${owner}'s ${target.item.name}${savedText(back)}.`,
  );
  passDays(ctx, w, rng, 1);
  return null;
}
