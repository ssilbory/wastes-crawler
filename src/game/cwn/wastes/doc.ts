// A settlement's street doc (vendor/cwn-srd/ 3.6.1 Installing Cyberware, 3.6.1.1 complications,
// 3.6.2 Removing Cyberware, 3.6.8.1 therapy, 2.5.1 and 2.5.3 Frailty), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes: Street docs). The crew waits out recovery there.
import type {
  Complication,
  Cyberware,
  Operator,
  WastesDoc,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { installTier, rollComplication, surgeryResult } from '../../../rules/cwn/cyber.ts';
import { NEW_CYBER_BONUS, recoveryDays, sellPrice } from '../../../rules/cwn/settlements.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { cyberState } from '../cyber.ts';
import { careKey, livingStrain } from './care.ts';
import { stockRng } from './market.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { turnedBefore } from './infection.ts';
import { passDays } from './rig-fights.ts';
import { gain, elsewhere, pack } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';
import { raceCyber, racePrice } from '../race.ts';

export const docHere = (ctx: WastesContext, w: WastesWorld): WastesDoc | null =>
  siteHere(ctx, w)?.services.doc ?? null;

/** The doc's 2d6 + skill total + tools (3.6.1), +1 for new cyber. */
export const surgery = (rng: Rng, doc: WastesDoc, bonus: number) =>
  rollDice(rng, 2, 6).reduce((a, b) => a + b, 0) + doc.skill + doc.tools + bonus;

const system = (ctx: WastesContext, id: string) =>
  ctx.data.cyberware.find((s) => s.id === id) as Cyberware;

/** The cyber on the doc's shelf this week. */
export function cyberShelf(ctx: WastesContext, w: WastesWorld): Cyberware[] {
  const site = siteHere(ctx, w);
  const doc = site?.services.doc;
  if (!site || !doc) return [];
  const rng = stockRng(ctx, w, site, 'cyber');
  const left = [...ctx.data.cyberware];
  const out: Cyberware[] = [];
  while (out.length < doc.cyberStock && left.length > 0)
    out.push(left.splice(rng.int(0, left.length - 1), 1)[0] as Cyberware);
  return out;
}

export interface SurgeryQuote {
  /** The system's price here (none for an implant the crew carries). */
  price: number;
  /** The surgery's price here (3.6.1). */
  fee: number;
  difficulty: number;
  days: number;
}

/** What putting in (or taking out) a system costs here, and how long the patient lies up. */
export function quote(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  carried: boolean,
  /** The patient's background: races pay more for cyber (Sam's call, 8f1). */
  background: string | null = null,
): SurgeryQuote {
  const s = system(ctx, id);
  const tier = installTier(ctx.data['install-tiers'], s.strain);
  return {
    price: carried ? 0 : priceHere(ctx, w, racePrice(ctx.rules, background, s.cost)),
    fee: priceHere(ctx, w, tier.cost),
    difficulty: tier.difficulty,
    days: recoveryDays(tier.recovery),
  };
}

const opIn = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id);
const update = (w: WastesWorld, o: Operator) => {
  replaceOperator(w, o.id, o);
};

/** Why a system can't go into an operator, with any new chrome syndromes taken (3.6.8.3). */
export function installProblem(
  ctx: WastesContext,
  w: WastesWorld,
  o: Operator,
  id: string,
  syndromes: readonly string[],
): string | null {
  const next = cyberState(
    ctx.data,
    ctx.rules.cyber,
    [...o.cyber, { id, complication: null }],
    [...o.syndromes, ...syndromes],
    o.scores,
    raceCyber(ctx.rules, o.background),
    ctx.rules.mods,
  );
  const max = next.strainMax + livingStrain(ctx, w, o);
  const other = next.problems.find((p) => !p.includes('System Strain is more'));
  if (other) return other;
  return next.strain > max ? `${next.strain} System Strain is more than the ${max} allowed` : null;
}

/**
 * 3.6.1: buys a system off the shelf (or brings one the crew carries) and has the doc put it in.
 * Success installs it; a miss by 1 or 2 installs it with a complication; worse, the patient drops
 * to 1 HP and the system comes back out, used. Alienation rises by the system's (3.6.8.1). The
 * crew waits out the recovery here.
 */
export function install(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operatorId: string,
  id: string,
  carried: boolean,
  syndromes: readonly string[],
  pay: Payment,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const doc = docHere(ctx, w);
  if (!doc) return 'there’s no street doc here';
  const o = opIn(w, operatorId);
  if (!o) return 'no such operator';
  const goods = pack(w);
  const at = goods.implants.findIndex((i) => i.id === id);
  if (carried ? at < 0 : !cyberShelf(ctx, w).some((s) => s.id === id))
    return carried ? 'the crew carries no such implant' : 'that isn’t on the shelf';
  const problem = installProblem(ctx, w, o, id, syndromes);
  if (problem) return problem;
  const q = quote(ctx, w, id, carried, o.background);
  const unpaid =
    paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, q.price + q.fee, pay);
  if (unpaid) return unpaid;
  if (carried) goods.implants = goods.implants.filter((_, i) => i !== at);
  const s = system(ctx, id);
  const result = surgeryResult(surgery(rng, doc, carried ? 0 : NEW_CYBER_BONUS), q.difficulty);
  const patient = opIn(w, operatorId) as Operator;
  if (result === 'failure') {
    update(w, { ...patient, hp: 1 });
    goods.implants = [...goods.implants, { id }];
    addLog(w, `${doc.name}'s surgery on ${o.name} fails; the ${s.name} comes back out, used.`);
  } else {
    const roll = result === 'complication' ? rollComplication(rng) : null;
    const glitch =
      roll === null ? null : (ctx.data.complications.find((c) => c.roll === roll) as Complication);
    const before = cyberState(
      ctx.data,
      ctx.rules.cyber,
      patient.cyber,
      patient.syndromes,
      patient.scores,
      raceCyber(ctx.rules, patient.background),
      ctx.rules.mods,
    );
    const cyber = [...patient.cyber, { id, complication: glitch?.id ?? null }];
    const taken = [...patient.syndromes, ...syndromes];
    const after = cyberState(
      ctx.data,
      ctx.rules.cyber,
      cyber,
      taken,
      patient.scores,
      raceCyber(ctx.rules, patient.background),
      ctx.rules.mods,
    );
    update(w, {
      ...patient,
      cyber,
      syndromes: taken,
      alienation: patient.alienation + after.alienation - before.alienation,
    });
    w.cyberCare = {
      ...w.cyberCare,
      [careKey(o.id, id)]: { due: w.day + ctx.content.cyberCare.intervalDays, malfunction: null },
    };
    addLog(
      w,
      glitch
        ? `${doc.name} puts ${s.name} into ${o.name}, but it comes out ${glitch.name.toLowerCase()}.`
        : `${doc.name} puts ${s.name} into ${o.name}.`,
    );
  }
  passDays(ctx, w, rng, q.days);
  if (turnedBefore(w, o, 'they were back on their feet')) return null;
  if (q.days > 0) addLog(w, `Day ${w.day}. ${o.name} is back on their feet.`);
  return null;
}

/**
 * 3.6.2: the doc takes a system out, at its installation difficulty, in an hour. On a success the
 * crew keeps it, used; on a failure it's ruined. Either way its Strain goes.
 */
export function removeCyber(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operatorId: string,
  id: string,
  pay: Payment,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const doc = docHere(ctx, w);
  if (!doc) return 'there’s no street doc here';
  const o = opIn(w, operatorId);
  const at = o?.cyber.findIndex((c) => c.id === id) ?? -1;
  if (!o || at < 0) return 'they have no such system';
  const q = quote(ctx, w, id, true);
  const unpaid = paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, q.fee, pay);
  if (unpaid) return unpaid;
  const patient = opIn(w, operatorId) as Operator;
  update(w, { ...patient, cyber: patient.cyber.filter((_, i) => i !== at) });
  w.cyberCare = Object.fromEntries(
    Object.entries(w.cyberCare).filter(([k]) => k !== careKey(o.id, id)),
  );
  const intact = surgery(rng, doc, 0) >= q.difficulty;
  const goods = pack(w);
  if (intact) goods.implants = [...goods.implants, { id }];
  addLog(
    w,
    `${doc.name} takes the ${system(ctx, id).name} out of ${o.name}${intact ? ' intact' : ', ruined'}.`,
  );
  return null;
}

/** The doc buys a carried implant, used, at the trade share of its list price. */
export function sellImplant(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  take: 'bullets' | 'scrap',
): string | null {
  const why = busy(w);
  if (why) return why;
  if (!docHere(ctx, w)) return 'there’s no street doc here';
  const goods = pack(w);
  const at = goods.implants.findIndex((i) => i.id === id);
  if (at < 0) return 'the crew carries no such implant';
  const dollars = sellPrice(system(ctx, id).cost, ctx.content.market.sellPercent);
  const got = Math.floor(dollars / ctx.content.currency[take === 'bullets' ? 'bullet' : 'scrap']);
  goods.implants = goods.implants.filter((_, i) => i !== at);
  gain(w, take, got);
  addLog(w, `The doc buys the ${system(ctx, id).name} for ${got} ${take}.`);
  return null;
}
