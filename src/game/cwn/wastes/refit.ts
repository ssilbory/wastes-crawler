// Changing the fittings and mounted guns of the rig and kept vehicles at a garage
// (docs/rules-adaptation.md, Chrome Wastes: Refits; 3.9.2 and 3.9.3 in
// vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt): a day's work a part, its price including the
// fitting. What comes off goes to the crew's parts, to fit again or sell.
import type { Operator, Part, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { mountable } from '../vehicles.ts';
import { givesQuarters } from './care.ts';
import { hasVehicle, hostName, loadoutOf, setLoadout, type VehicleRef } from './chassis.ts';
import { fitProblem, offProblem } from './fit.ts';
import { clampHost, garageHere, hostProblem, vehicleGone } from './garage.ts';
import { takeOne } from './inventory.ts';
import { payFor, type Payment } from './money.ts';
import { pack, present } from './party.ts';
import { dropPart, partCost, partName, partsOn, samePart, withoutPart, withPart } from './parts.ts';
import { passDays } from './rig-fights.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { strainSlack } from './strain.ts';
import { addLog, type WastesContext } from './world.ts';

/** Where a part to fit comes from: the garage's shelf, the crew's parts, or someone's own gun. */
export type PartSource = 'shelf' | 'parts' | { operator: string };

export interface RefitOffer {
  part: Part;
  from: PartSource;
  dollars: number;
  /** Why it can't be fitted now, or null. */
  problem: string | null;
}

/** Why this vehicle can't be refitted here by the group being played, or null. */
export function refitProblem(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): string | null {
  return busy(w) ?? (garageHere(ctx, w) ? hostProblem(w, ref) : 'that takes a garage');
}

/** The unmodded guns in someone's pack that a vehicle could carry. */
const ownGuns = (ctx: WastesContext, o: Operator) =>
  o.inventory.filter(
    (i) =>
      i.kind === 'weapon' &&
      i.serial === undefined &&
      mountable(ctx.data, ctx.rules.vehicles, i.id),
  );

/**
 * Whether someone would have no gun left once one of these is mounted. A gun is fired with an
 * attribute; a demo charge or a mine is set, with none (3.4.4), and is no gun.
 */
export function lastGun(ctx: WastesContext, o: Operator, id: string): boolean {
  const guns = o.inventory.filter((i) => {
    const w = ctx.data.weapons.find((x) => i.kind === 'weapon' && x.id === i.id);
    return w !== undefined && w.category !== 'melee' && w.attributes.length > 0;
  });
  return guns.every((i) => i.id === id) && guns.reduce((n, i) => n + i.quantity, 0) === 1;
}

/** A vehicle's loadout with one more part, for the checks that compare before and after. */
const plus = (ctx: WastesContext, w: WastesWorld, ref: VehicleRef, part: Part) =>
  withPart(loadoutOf(ctx, w, ref), part);

/** What could be fitted to a vehicle: the crew's parts, their own guns, then the garage's shelf. */
export function refitOffers(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): RefitOffer[] {
  if (!hasVehicle(w, ref)) return [];
  const why = refitProblem(ctx, w, ref);
  const offer = (part: Part, from: PartSource, dollars = 0): RefitOffer => ({
    part,
    from,
    dollars,
    problem:
      why ??
      (part.kind === 'weapon' && !mountable(ctx.data, ctx.rules.vehicles, part.id)
        ? 'it can’t be mounted on a vehicle'
        : fitProblem(ctx, w, plus(ctx, w, ref, part), ref)),
  });
  const { parts } = pack(w);
  const { fittings, guns } = ctx.rules.vehicles.refit;
  return [
    ...parts
      .filter((p, i) => parts.findIndex((q) => samePart(p, q)) === i)
      .map((p) => offer(p, 'parts')),
    ...present(w).flatMap((o) =>
      ownGuns(ctx, o).map((i) => offer({ kind: 'weapon', id: i.id }, { operator: o.id })),
    ),
    ...partsOn({ fittings, weapons: guns }).map((p) =>
      offer(p, 'shelf', priceHere(ctx, w, partCost(ctx, p))),
    ),
  ];
}

const sameSource = (a: PartSource, b: PartSource): boolean =>
  typeof a === 'string' || typeof b === 'string' ? a === b : a.operator === b.operator;

/** Lets the days of a job pass, then says it's done unless the vehicle or the game was lost. */
function work(ctx: WastesContext, w: WastesWorld, rng: Rng, ref: VehicleRef, done: string): null {
  const on = hostName(ctx, w, ref);
  passDays(ctx, w, rng, ctx.rules.vehicles.refit.days);
  if (w.over || vehicleGone(w, ref, on)) return null;
  addLog(w, `Day ${w.day}. ${done}`);
  return null;
}

/** Fits a part to a vehicle: pays for it or takes it from the crew, and works the days. */
export function fitPart(
  ctx: WastesContext,
  w: WastesWorld,
  part: Part,
  from: PartSource,
  pay: Payment,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  const why = refitProblem(ctx, w, ref);
  if (why) return why;
  const offer = refitOffers(ctx, w, ref).find(
    (o) => samePart(o.part, part) && sameSource(o.from, from),
  );
  if (!offer) return 'there’s no such part';
  if (offer.problem) return offer.problem;
  if (from === 'shelf') {
    const unpaid =
      paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, offer.dollars, pay);
    if (unpaid) return unpaid;
  } else if (from === 'parts') {
    const goods = pack(w);
    goods.parts = dropPart(goods.parts, part);
  } else {
    w.crew = w.crew.map((o) => {
      const gun = o.id === from.operator && ownGuns(ctx, o).find((i) => i.id === part.id);
      return gun ? takeOne(o, gun) : o;
    });
  }
  setLoadout(ctx, w, ref, plus(ctx, w, ref, part));
  const name = partName(ctx, part);
  const on = hostName(ctx, w, ref);
  const owner = typeof from === 'string' ? null : w.crew.find((o) => o.id === from.operator);
  const how = owner ? `, ${owner.name}’s own` : from === 'shelf' ? ` for $${offer.dollars}` : '';
  addLog(w, `The garage starts work: the ${name} goes on ${on}${how}.`);
  return work(ctx, w, rng, ref, `The ${name} is on ${on}.`);
}

/** Whose infection would be past their maximum with no quarters, by name, or null. */
function wouldTurn(ctx: WastesContext, w: WastesWorld): string | null {
  const squatter = ctx.content.living.strain.squatter;
  const over = w.crew.find(
    (o) => w.infected.includes(o.id) && strainSlack(ctx, w, o, squatter) < 0,
  );
  return over ? `${over.name} would turn without them: cure the infection first` : null;
}

/** Whether taking this part off leaves the crew with no Living Quarters in the rig. */
export function losesQuarters(
  ctx: WastesContext,
  w: WastesWorld,
  part: Part,
  ref: VehicleRef,
): boolean {
  if (ref !== 'rig' || part.kind !== 'fitting') return false;
  const now = loadoutOf(ctx, w);
  return givesQuarters(ctx, now.fittings) && !givesQuarters(ctx, withoutPart(now, part).fittings);
}

/** Why a part can't come off a vehicle now, or null. */
export function takeOffProblem(
  ctx: WastesContext,
  w: WastesWorld,
  part: Part,
  ref: VehicleRef = 'rig',
): string | null {
  const why = refitProblem(ctx, w, ref);
  if (why) return why;
  const now = loadoutOf(ctx, w, ref);
  if (!partsOn(now).some((p) => samePart(p, part)))
    return `${hostName(ctx, w, ref)} has no such part`;
  const off = offProblem(ctx, w, withoutPart(now, part), ref);
  return off ?? (losesQuarters(ctx, w, part, ref) ? wouldTurn(ctx, w) : null);
}

/** Takes a part off a vehicle and into the crew's parts, over the days it takes. */
export function takeOffPart(
  ctx: WastesContext,
  w: WastesWorld,
  part: Part,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  const why = takeOffProblem(ctx, w, part, ref);
  if (why) return why;
  setLoadout(ctx, w, ref, withoutPart(loadoutOf(ctx, w, ref), part));
  // Hit points past what it now has are lost (3.9.2, Extra Durability).
  clampHost(ctx, w, ref);
  const goods = pack(w);
  goods.parts = [...goods.parts, { kind: part.kind, id: part.id }];
  const name = partName(ctx, part);
  addLog(w, `The garage starts work: the ${name} comes off ${hostName(ctx, w, ref)}.`);
  return work(ctx, w, rng, ref, `The ${name} is with the crew’s parts.`);
}
