// How a careful crew in pnpm chrome:sites looks after itself: Heal Injury wherever it can cast it,
// a retreat once it's badly hurt, and nights at the rig until it's mended.
import type { Operator, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { suggestCampPlan } from '../../src/game/cwn/wastes/camp-plan.ts';
import { frailtyPhysicians, treatCrewFrailty } from '../../src/game/cwn/wastes/clinic.ts';
import { castHealInjury, effortLeft, prepare } from '../../src/game/cwn/wastes/magic.ts';
import { everyPatient, type Patient } from '../../src/game/cwn/wastes/patients.ts';
import { camp } from '../../src/game/cwn/wastes/travel.ts';
import type { Rng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

/** The crew leaves with less than this share of the hit points those alive can have, */
export const LEAVE_AT = 0.5;
/** or with anyone at this share of their own or less. */
export const WORST = 0.25;
/** They go back in with this share of them. */
export const MENDED_AT = 0.9;
/** The last day to go in: a generated site restocks after it, and the work starts over. */
export const LAST_DAY = ctx.crawl.rules.restockDays;

const HEAL = 'heal-injury';

export const hitPoints = (crew: readonly Operator[]): number => crew.reduce((n, o) => n + o.hp, 0);
const fullHealth = (crew: readonly Operator[]): number => crew.reduce((n, o) => n + o.maxHp, 0);

export const badlyHurt = (crew: readonly Operator[]): boolean =>
  hitPoints(crew) < LEAVE_AT * fullHealth(crew) || crew.some((o) => o.hp <= o.maxHp * WORST);

const mended = (crew: readonly Operator[]): boolean =>
  hitPoints(crew) >= MENDED_AT * fullHealth(crew) && !badlyHurt(crew);

const healers = (w: WastesWorld) => w.crew.filter((o) => o.spells.includes(HEAL));

/** Heal Injury goes beside the spells a healer has ready, if there's room for it. */
export function packHealing(w: WastesWorld): void {
  for (const o of healers(w))
    if (!o.prepared.includes(HEAL)) prepare(ctx, w, o.id, [...o.prepared, HEAL]);
}

/** Casts Heal Injury while anyone needs it: the Infected, then the Frail, then the worst hurt. */
export function castHealing(w: WastesWorld, rng: Rng, below: number): void {
  const need = (p: Patient): number => {
    if (p.room < 1) return 0;
    if (w.infected.includes(p.id)) return 3;
    if (w.frail.some((f) => f.id === p.id)) return 2;
    return p.hp < p.maxHp && p.hp <= p.maxHp * below ? 1 - p.hp / p.maxHp : 0;
  };
  for (;;) {
    const healer = w.crew.find((o) => o.prepared.includes(HEAL) && effortLeft(ctx, w, o) >= 1);
    const patient = everyPatient(ctx, w).sort((a, b) => need(b) - need(a))[0];
    if (!healer || !patient || need(patient) === 0) return;
    const why = castHealInjury(ctx, w, rng, healer.id, patient.id);
    if (why) throw new Error(why);
  }
}

function treatFrail(w: WastesWorld, rng: Rng): void {
  for (const f of w.frail.filter((x) => !x.tried)) {
    const physician = frailtyPhysicians(w)[0];
    if (physician) treatCrewFrailty(ctx, w, rng, physician.id, f.id);
  }
}

/** Nights at the rig, the days between spent healing, until the crew is mended or out of days. */
export function rest(w: WastesWorld, rng: Rng): void {
  const usual = healers(w).map((o) => [o.id, o.prepared] as const);
  do {
    for (const o of healers(w)) if (!o.prepared.includes(HEAL)) prepare(ctx, w, o.id, [HEAL]);
    treatFrail(w, rng);
    castHealing(w, rng, 1);
    const why = camp(ctx, w, rng, suggestCampPlan(ctx, w));
    if (why ?? w.encounter) throw new Error(why ?? 'foes came in the night');
    if (w.over) return;
    for (const [id, spells] of usual) prepare(ctx, w, id, spells);
  } while (w.day <= LAST_DAY && !mended(w.crew));
}
