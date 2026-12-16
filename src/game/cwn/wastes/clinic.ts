// A street doc's clinic beyond surgery (vendor/cwn-srd/ 2.5.1 and 2.5.3 Frailty, 3.6.8.1 therapy),
// with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Street docs). The crew waits there.
import type { Operator, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  BED_REST_DAYS,
  FRAILTY_DIFFICULTY,
  THERAPY_DAYS,
  THERAPY_WEEK_COST,
} from '../../../rules/cwn/settlements.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { MEDKITS } from '../combat/setup.ts';
import { cyberState } from '../cyber.ts';
import { raceCyber } from '../race.ts';
import { docHere, surgery } from './doc.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { DAY_SPENT } from './travel.ts';
import { passDays } from './rig-fights.ts';
import { operatorSheet } from '../sheet.ts';
import { cureInfection, passSteps, turnedBefore } from './infection.ts';
import { elsewhere, present } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

const opIn = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id);
const update = (w: WastesWorld, o: Operator) => {
  replaceOperator(w, o.id, o);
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
  const why = busy(w) ?? elsewhere(w, operatorId);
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
  resolveFrailty(w, operatorId, name, doc.name, cured);
  return null;
}

function resolveFrailty(
  w: WastesWorld,
  id: string,
  patient: string,
  physician: string,
  cured: boolean,
) {
  w.frail = cured
    ? w.frail.filter((f) => f.id !== id)
    : w.frail.map((f) => (f.id === id ? { ...f, tried: true } : f));
  addLog(
    w,
    cured
      ? `${physician} cures ${patient}'s Frailty.`
      : `${physician} can't cure ${patient}'s Frailty.`,
  );
}

export function frailtyPhysicians(w: WastesWorld): Operator[] {
  return present(w).filter(
    (o) =>
      o.skills.heal !== undefined &&
      o.foci.some((f) => f.id === 'healer' || f.id === 'cyberdoc') &&
      o.inventory.some((i) => i.kind === 'gear' && MEDKITS.includes(i.id)),
  );
}

/** CWN SRD 2.5.1 (physician's cure), 1.6.1 (Healer and Cyberdoc), and 3.6.1.2 (cyberdoc kits). */
export function treatCrewFrailty(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  physicianId: string,
  patientId: string,
): string | null {
  const why = busy(w) ?? elsewhere(w, patientId);
  if (why) return why;
  const physician = frailtyPhysicians(w).find((o) => o.id === physicianId);
  if (!physician) return 'treatment needs a Healer or Cyberdoc with a medical kit';
  const frail = w.frail.find((f) => f.id === patientId);
  const patient = opIn(w, patientId);
  if (!frail || !patient) return 'they aren’t Frail';
  if (frail.tried) return 'a physician has had their one try: bed rest it is';
  if (w.steps >= ctx.content.travel.stepsPerDay) return DAY_SPENT;

  const { modifiers } = operatorSheet(ctx.data, ctx.rules, physician);
  const attribute = Math.max(modifiers.int, modifiers.dex);
  // frailtyPhysicians lists only those with Heal.
  const heal = physician.skills.heal as number;
  const healer = physician.foci.some((f) => f.id === 'healer');
  const cured = healer
    ? rollDice(rng, 3, 6)
        .sort((a, b) => b - a)
        .slice(0, 2)
        .reduce((sum, die) => sum + die, heal + attribute) >= FRAILTY_DIFFICULTY
    : cwnSkillCheck(rng, heal, attribute, FRAILTY_DIFFICULTY).success;

  resolveFrailty(w, patientId, patient.name, physician.name, cured);
  passSteps(ctx, w, 1);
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
  const why = busy(w) ?? elsewhere(w, operatorId);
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
  const resting = new Set(present(w).map((o) => o.id));
  if (!w.frail.some((f) => resting.has(f.id))) return 'no one is Frail';
  if (siteHere(ctx, w)?.kind !== 'settlement') return 'rest up in a settlement';
  const medic = present(w).some(
    (o) =>
      o.skills.heal !== undefined &&
      !w.frail.some((f) => f.id === o.id) &&
      o.inventory.some((i) => i.kind === 'gear' && MEDKITS.includes(i.id)),
  );
  if (!docHere(ctx, w) && !medic) return 'bed rest needs a doc, or a medic with a medkit';
  passDays(ctx, w, rng, BED_REST_DAYS);
  if (!w.frail.some((f) => resting.has(f.id))) {
    addLog(w, `Day ${w.day}. No one Frail is left to cure.`);
    return null;
  }
  addLog(w, `Day ${w.day}. A week of bed rest cures the ${w.away ? 'party' : 'crew'}'s Frailty.`);
  w.frail = w.frail.filter((f) => !resting.has(f.id));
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
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  if (!docHere(ctx, w)) return 'there’s no clinic here';
  const o = opIn(w, operatorId);
  if (!o) return 'no such operator';
  const floor = cyberState(
    ctx.data,
    ctx.rules.cyber,
    o.cyber,
    o.syndromes,
    o.scores,
    raceCyber(ctx.rules, o.background),
    ctx.rules.mods,
  ).alienation;
  if (o.alienation <= floor) return 'therapy can’t lower it further';
  const fee = priceHere(ctx, w, THERAPY_WEEK_COST);
  const unpaid = paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, fee, pay);
  if (unpaid) return unpaid;
  passDays(ctx, w, rng, THERAPY_DAYS);
  if (turnedBefore(w, o, 'the week of therapy was over')) return null;
  const after = opIn(w, operatorId) as Operator;
  update(w, { ...after, alienation: after.alienation - 1 });
  addLog(w, `Day ${w.day}. A week of therapy eases ${o.name}'s Alienation.`);
  return null;
}
