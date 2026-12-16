// Summoners and their spirits in the wastes (vendor/cwn-srd/ 6.2.1 Summoner Effort, 6.2.3.1 ritual
// summoning, 6.2.4 dispelling), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes
// summoners): a ritual takes an eighth of the day; ritual spirits travel with the crew, called
// or dismissed, and are whole again each morning.
import type { Operator, SpiritDesign, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { ritualCost, spiritStats } from '../../../rules/cwn/summoning.ts';
import type { Battle, Combatant, SummonKit } from '../combat/types.ts';
import { spiritCombatant } from '../combat/spirits.ts';
import { formOf, formProblem, isSummoner, summonEffortMaxOf, summonOf } from '../summoning.ts';
import { operatorSheet } from '../sheet.ts';
import { elsewhere } from './party.ts';
import { addLog, type WastesContext } from './world.ts';
import { linksOf } from './links.ts';
import { passSteps, turnedBefore } from './infection.ts';
import { isMage } from '../magic.ts';

type Spirit = WastesWorld['spirits'][number];

export function summonEffortMax(ctx: WastesContext, o: Operator): number {
  return summonEffortMaxOf(
    ctx.data,
    o,
    operatorSheet(ctx.data, ctx.rules, o).modifiers,
    ctx.rules.mods,
  );
}

/**
 * Effort bound up in the summoner's ritual spirits, back only the morning after they're gone, and
 * a point for each linked magic item, unless Mage Effort holds it (6.4.2).
 */
const bound = (w: WastesWorld, o: Operator) =>
  w.spirits.filter((s) => s.summoner === o.id).reduce((t, s) => t + s.cost, 0) +
  (isMage(o) ? 0 : linksOf(w, o.id));

export function summonEffortLeft(ctx: WastesContext, w: WastesWorld, o: Operator): number {
  return w.summonEffort[o.id] ?? Math.max(0, summonEffortMax(ctx, o) - bound(w, o));
}

const hpOf = (ctx: WastesContext, w: WastesWorld, s: Spirit): number => {
  const o = w.crew.find((x) => x.id === s.summoner) as Operator;
  return spiritStats(formOf(ctx.data, s.design), s.design.powers, o.level, summonOf(o)).hp;
};

/** Each morning: Effort back but for what the spirits hold, and the spirits whole again. */
export function morningSpirits(ctx: WastesContext, w: WastesWorld): void {
  w.summonEffort = Object.fromEntries(
    w.crew
      .filter(isSummoner)
      .map((o) => [o.id, Math.max(0, summonEffortMax(ctx, o) - bound(w, o))]),
  );
  w.spirits = w.spirits.map((s) => ({ ...s, hp: hpOf(ctx, w, s) }));
}

/** Hit dice of the summoner's spirits now serving (6.2.3.1 step 3). */
export const spiritHitDice = (ctx: WastesContext, w: WastesWorld, id: string): number =>
  w.spirits
    .filter((s) => s.summoner === id)
    .reduce((t, s) => t + formOf(ctx.data, s.design).hitDice, 0);

/**
 * 6.2.3.1: two hours of ritual (an eighth of the day, Sam's call) and Effort for the day of the
 * design's cost; the spirit serves until it's destroyed or dispelled.
 */
export function ritualSummon(
  ctx: WastesContext,
  w: WastesWorld,
  summonerId: string,
  designId: string,
): string | null {
  if (w.over || w.encounter || w.crawl) return 'not now';
  const gone = elsewhere(w, summonerId);
  if (gone) return gone;
  const o = w.crew.find((x) => x.id === summonerId);
  const design = o?.designs.find((d) => d.id === designId);
  if (!o || !design) return 'no such design';
  const problem = formProblem(ctx.data, o, design);
  if (problem) return problem;
  if (spiritHitDice(ctx, w, o.id) + formOf(ctx.data, design).hitDice > o.level)
    return `${o.name} can't hold more than ${o.level} hit dice of spirits`;
  if (w.steps + 1 > ctx.content.travel.stepsPerDay) return 'the day is spent: make camp';
  const cost = ritualCost(design.powers.length, summonOf(o));
  const left = summonEffortLeft(ctx, w, o);
  if (left < cost) return `${o.name} needs ${cost} Summoner Effort and has ${left}`;
  passSteps(ctx, w, 1);
  if (turnedBefore(w, o, 'the ritual was done')) return null;
  w.summonEffort = { ...w.summonEffort, [o.id]: left - cost };
  const n = Math.max(0, ...w.spirits.map((s) => Number(s.id.split('-').at(-1)))) + 1;
  const spirit: Spirit = {
    id: `spirit-${n}`,
    summoner: o.id,
    design: { ...design, powers: [...design.powers] },
    cost,
    hp: 0,
    called: true,
  };
  w.spirits = [...w.spirits, { ...spirit, hp: hpOf(ctx, w, spirit) }];
  addLog(w, `${o.name} summons a ${design.name} spirit (${cost} Effort until it's gone).`);
  return null;
}

/** 6.2.4: the spirit goes back; its Effort returns the next morning. */
export function dispelSpirit(w: WastesWorld, id: string): string | null {
  const s = w.spirits.find((x) => x.id === id);
  if (!s) return 'no such spirit';
  const gone = elsewhere(w, s.summoner);
  if (gone) return gone;
  w.spirits = w.spirits.filter((x) => x.id !== id);
  addLog(w, `The ${s.design.name} spirit is dispelled.`);
  return null;
}

/** 6.2.3: a dismissed spirit stays bound but sits out the fights until called. */
export function callSpirit(w: WastesWorld, id: string, called: boolean): string | null {
  const s = w.spirits.find((x) => x.id === id);
  if (!s) return 'no such spirit';
  const gone = elsewhere(w, s.summoner);
  if (gone) return gone;
  w.spirits = w.spirits.map((x) => (x.id === id ? { ...x, called } : x));
  addLog(w, `The ${s.design.name} spirit is ${called ? 'called' : 'dismissed'}.`);
  return null;
}

/** The called ritual spirits beside their summoners as the fight starts, and the day's Effort. */
export function spiritsToFight(
  ctx: WastesContext,
  w: WastesWorld,
  op: Combatant,
  o: Operator,
): Combatant[] {
  const kit = op.summon as SummonKit | null;
  if (!kit) return [];
  kit.dayEffort = summonEffortLeft(ctx, w, o);
  kit.effort = kit.dayEffort;
  kit.hitDice = spiritHitDice(ctx, w, o.id);
  return w.spirits
    .filter((s) => s.summoner === o.id && s.called && s.hp > 0)
    .map((s) => spiritCombatant(s.design as SpiritDesign, op, kit, s.id, s.hp, true, 1));
}

/**
 * After the fight: ritual spirits keep their wounds, those that left it with their summoner
 * included; the destroyed and dispelled are gone, and so are all of a dead summoner's; immediate
 * spirits vanish; Effort committed stays spent.
 */
export function spiritsAfterFight(w: WastesWorld, b: Battle): void {
  for (const c of b.combatants.filter((x) => x.summon)) {
    const kit = c.summon as SummonKit;
    w.summonEffort = { ...w.summonEffort, [c.id]: kit.dayEffort - kit.dayCommitted };
  }
  w.spirits = w.spirits.flatMap((s) => {
    if (!w.crew.some((o) => o.id === s.summoner)) return [];
    const c = b.combatants.find((x) => x.id === s.id);
    if (!c) return [s];
    return c.status === 'up' || c.status === 'fled' ? [{ ...s, hp: c.hp }] : [];
  });
}
