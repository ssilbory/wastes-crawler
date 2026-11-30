// A street doc's clinic beyond surgery (vendor/cwn-srd/ 2.5.1 and 2.5.3 Frailty, 3.6.8.1 therapy),
// with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Street docs). The crew waits there.
import type { Operator, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  BED_REST_DAYS,
  FRAILTY_DIFFICULTY,
  THERAPY_DAYS,
  THERAPY_WEEK_COST,
} from '../../../rules/cwn/settlements.ts';
import type { Rng } from '../../../rules/rng.ts';
import { MEDKITS } from '../combat/setup.ts';
import { cyberState } from '../cyber.ts';
import { docHere, surgery } from './doc.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { passDay } from './travel.ts';
import { cureInfection } from './infection.ts';
import { addLog, type WastesContext } from './world.ts';

const opIn = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id);
const update = (w: WastesWorld, o: Operator) => {
  w.crew = w.crew.map((x) => (x.id === o.id ? o : x));
};

/**
 * 2.5.1: a physician's one try at curing Frailty, a Heal check at difficulty 10 with a medkit
 * and an hour's work. The doc charges as for the smallest surgery (Sam's call, Street docs).
 */
export function treatFrailty(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operatorId: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const doc = docHere(ctx, w);
  if (!doc) return 'there’s no street doc here';
  const frail = w.frail.find((f) => f.id === operatorId);
  if (!frail) return 'they aren’t Frail';
  if (frail.tried) return 'a physician has had their one try: bed rest it is';
  const fee = priceHere(ctx, w, (ctx.data['install-tiers'][0] as { cost: number }).cost);
  const unpaid = paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, fee, pay);
  if (unpaid) return unpaid;
  const name = (opIn(w, operatorId) as Operator).name;
  const cured = surgery(rng, doc, 0) - doc.tools >= FRAILTY_DIFFICULTY;
  w.frail = cured
    ? w.frail.filter((f) => f.id !== operatorId)
    : w.frail.map((f) => (f.id === operatorId ? { ...f, tried: true } : f));
  addLog(
    w,
    cured ? `${doc.name} cures ${name}'s Frailty.` : `${doc.name} can't cure ${name}'s Frailty.`,
  );
  return null;
}

/**
 * Sam's call (8f2): a street doc burns out a zombie infection, for the smallest surgery's price.
 */
export function treatInfection(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const doc = docHere(ctx, w);
  if (!doc) return 'there’s no street doc here';
  if (!w.infected.includes(operatorId)) return 'they aren’t Infected';
  const fee = priceHere(ctx, w, (ctx.data['install-tiers'][0] as { cost: number }).cost);
  const unpaid = paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, fee, pay);
  if (unpaid) return unpaid;
  cureInfection(w, operatorId, doc.name);
  return null;
}

/**
 * 2.5.3: a week of bed rest with medical care (a doc here, or someone with Heal-0 and a medkit)
 * cures the Frail. The crew waits.
 */
export function bedRest(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = busy(w);
  if (why) return why;
  if (w.frail.length === 0) return 'no one is Frail';
  if (siteHere(ctx, w)?.kind !== 'settlement') return 'rest up in a settlement';
  const medic = w.crew.some(
    (o) =>
      o.skills.heal !== undefined &&
      !w.frail.some((f) => f.id === o.id) &&
      o.inventory.some((i) => i.kind === 'gear' && MEDKITS.includes(i.id)),
  );
  if (!docHere(ctx, w) && !medic) return 'bed rest needs a doc, or a medic with a medkit';
  for (let i = 0; i < BED_REST_DAYS; i++) passDay(ctx, w, rng);
  addLog(w, `Day ${w.day}. A week of bed rest cures the crew's Frailty.`);
  w.frail = [];
  return null;
}

/**
 * 3.6.8.1: a week of therapy with a cyberpsychologist at the clinic, about $2,000, lowers
 * Alienation by one, never below what the installed cyber imposes.
 */
export function therapy(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operatorId: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  if (!docHere(ctx, w)) return 'there’s no clinic here';
  const o = opIn(w, operatorId);
  if (!o) return 'no such operator';
  const floor = cyberState(ctx.data, ctx.rules.cyber, o.cyber, o.syndromes, o.scores).alienation;
  if (o.alienation <= floor) return 'therapy can’t lower it further';
  const fee = priceHere(ctx, w, THERAPY_WEEK_COST);
  const unpaid = paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, fee, pay);
  if (unpaid) return unpaid;
  for (let i = 0; i < THERAPY_DAYS; i++) passDay(ctx, w, rng);
  const after = opIn(w, operatorId) as Operator;
  update(w, { ...after, alienation: after.alienation - 1 });
  addLog(w, `Day ${w.day}. A week of therapy eases ${o.name}'s Alienation.`);
  return null;
}
