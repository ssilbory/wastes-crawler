// Daily upkeep of the crew in the wastes: living costs (vendor/cwn-srd/ 3.2.1, 3.9.2 Living
// Quarters) and cyber maintenance (3.6.4, with 3.6.1.1 complications for neglected cyber), per
// Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Living, Cyber upkeep).
import type {
  Complication,
  Cyberware,
  Operator,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { monthlyMaintenance, rollComplication } from '../../../rules/cwn/cyber.ts';
import type { Rng } from '../../../rules/rng.ts';
import { needsNoUpkeep } from '../mod-effects.ts';
import { loadoutOf } from './chassis.ts';
import { payGuards } from './guards.ts';
import { payFromStash } from './money.ts';
import { party, rigCrew } from './party.ts';
import { addLog, type WastesContext } from './world.ts';

export const careKey = (operatorId: string, systemId: string) => `${operatorId}:${systemId}`;

/** An Ace Driver or Roamer, who scrounges vehicle parts and lives well in one (3.9.1, 3.9.2). */
export const scrounger = (o: Operator) =>
  o.foci.some((f) => f.id === 'ace-driver' || f.id === 'roamer');

/** Whether these fittings give a crew somewhere to live: Living Quarters (3.9.2). */
export const givesQuarters = (ctx: WastesContext, fittings: readonly string[]): boolean =>
  ctx.rules.vehicles.fittings.some(
    (f) => f.service === 'living-quarters' && fittings.includes(f.id),
  );

/** Whether the crew lives in the rig's Living Quarters; a kept vehicle's house no one (Living). */
export const hasQuarters = (ctx: WastesContext, w: WastesWorld): boolean =>
  givesQuarters(ctx, loadoutOf(ctx, w).fittings);

/** Whether the crew squats in its quarters for want of the month's living, and sleeps badly. */
export const squatting = (ctx: WastesContext, w: WastesWorld): boolean =>
  w.living.squatting && hasQuarters(ctx, w);

/** 3.2.1 and 3.9.2: the change to an operator's max System Strain from living in quarters. */
export function quarteredStrain(
  ctx: WastesContext,
  w: Pick<WastesWorld, 'living'>,
  o: Operator,
): number {
  const s = ctx.content.living.strain;
  if (w.living.squatting) return s.squatter;
  return scrounger(o) ? s.middle : s.slum;
}

/**
 * The change to an operator's max System Strain from how the crew lives: with no quarters in the
 * rig, everyone lives as a squatter (3.2.1; Sam's call, Living).
 */
export const livingStrain = (ctx: WastesContext, w: WastesWorld, o: Operator): number =>
  hasQuarters(ctx, w) ? quarteredStrain(ctx, w, o) : ctx.content.living.strain.squatter;

/**
 * The month's living costs come due; unpaid, the crew squats until it can pay (3.2.1). With no
 * quarters there is nothing to pay for, and a month that ran out comes due once they're back.
 */
export function payLiving(ctx: WastesContext, w: WastesWorld): void {
  if (!hasQuarters(ctx, w)) {
    w.living = { ...w.living, squatting: false };
    return;
  }
  if (w.day <= w.living.paidThrough) return;
  const dollars = ctx.content.living.price * w.crew.length;
  if (payFromStash(ctx, w, dollars)) {
    w.living = { paidThrough: w.day - 1 + ctx.content.living.monthDays, squatting: false };
    addLog(w, `The crew pays $${dollars} for the month's living.`);
  } else if (!w.living.squatting) {
    w.living = { ...w.living, squatting: true };
    addLog(w, `The crew can't pay the month's $${dollars} of living, and squats in the rig.`);
  }
}

/**
 * 3.6.4: each system wants maintenance every month (twice as often if Fussy), costing 5% of its
 * base price in supplies and someone with Fix-0 or Heal-0 (Fix-1 or Heal-1 if Complicated).
 * Overdue cyber malfunctions with a rolled complication until it's kept up.
 */
export function maintainCyber(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const care: WastesWorld['cyberCare'] = {};
  // With the crew split, each group sees to its own with the supplies it has.
  const groups = w.away
    ? [
        { crew: rigCrew(w), goods: w.stash },
        { crew: party(w), goods: w.away.finds },
      ]
    : [{ crew: w.crew, goods: w.stash }];
  for (const { crew, goods } of groups) {
    const best = (id: string) => Math.max(-1, ...crew.map((o) => o.skills[id] ?? -1));
    const skill = Math.max(best('fix'), best('heal'));
    for (const [o, c] of crew.flatMap((x) => x.cyber.map((y) => [x, y] as const))) {
      const key = careKey(o.id, c.id);
      // Low Maintenance: no monthly upkeep while the mod works (3.6.6), once any fault is mended.
      if (needsNoUpkeep(ctx.rules.mods, c.mods) && !w.cyberCare[key]?.malfunction) continue;
      const system = ctx.data.cyberware.find((s) => s.id === c.id) as Cyberware;
      const interval = ctx.content.cyberCare.intervalDays / (c.complication === 'fussy' ? 2 : 1);
      const entry = w.cyberCare[key] ?? { due: w.day + interval, malfunction: null };
      care[key] = entry;
      if (w.day < entry.due) continue;
      const cost = monthlyMaintenance(system.cost);
      const able = skill >= (c.complication === 'complicated' ? 1 : 0);
      if (able && goods.supplies >= cost) {
        goods.supplies -= cost;
        care[key] = { due: w.day + interval, malfunction: null };
        if (entry.malfunction) addLog(w, `${o.name}'s ${system.name} works again.`);
      } else if (!entry.malfunction) {
        const roll = rollComplication(rng);
        // The SRD's table has a line for every face of the d12.
        const glitch = ctx.data.complications.find((x) => x.roll === roll) as Complication;
        care[key] = { ...entry, malfunction: glitch.id };
        addLog(
          w,
          `${o.name}'s ${system.name} goes unmaintained and turns ${glitch.name.toLowerCase()}.`,
        );
      }
    }
  }
  w.cyberCare = care;
}

/** A day's upkeep: the month's living, the guards' wages, then the cyber. */
export function dailyCare(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  payLiving(ctx, w);
  payGuards(ctx, w);
  maintainCyber(ctx, w, rng);
}
