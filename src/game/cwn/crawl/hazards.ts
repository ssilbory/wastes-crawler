// What a crawl site does to the crew (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Wandering foes, Traps): mission time and its wandering-foe checks (2.1.3), and traps that hit the
// lead for their damage, an Evasion save for half (2.3.0). Hurt outside a fight, the dying get one
// try at stabilizing (2.5.1).
import type { CrawlTrap, WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { checksDue, trapDamage } from '../../../rules/cwn/crawl.ts';
import { cwnSave, cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { cwnStabilizeDifficulty } from '../../../rules/cwn/injury.ts';
import { encounterCheck, weightedPick } from '../../../rules/cwn/wastes.ts';
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { MEDKITS } from '../combat/setup.ts';
import { operatorSheet } from '../sheet.ts';
import { triesDrugs } from '../combat/gear-actions.ts';
import { armorModEffects, wornMods } from '../mod-effects.ts';
import { artSkillBonus, hasArt } from '../graced.ts';
import { addLog, replaceOperator, type WastesContext } from '../wastes/world.ts';
import { restMods, suitTried } from '../wastes/mod-charges.ts';
import { groupSize } from '../wastes/meetings.ts';
import { afterLoss, loseOperator } from '../wastes/losses.ts';
import { crawlSite, walkers, type Crawl } from './levels.ts';
import { sealedLevel } from '../net/effects.ts';
import { patrolCheck, raiseAlert } from './raid.ts';
import { shedFuel } from '../wastes/fuel.ts';

/** Mission time passes; each wandering-foe check that falls due may bring the site's wanderers. */
export function spend(ctx: WastesContext, w: WastesWorld, rng: Rng, minutes: number): void {
  const crawl = w.crawl as Crawl;
  const due = checksDue(crawl.minutes, crawl.minutes + minutes, ctx.crawl.rules.checkEveryMinutes);
  crawl.minutes += minutes;
  restMods(w, minutes);
  for (let i = 0; i < due; i++) wanderCheck(ctx, w, rng);
}

/** One wandering-foe check: 1 in N, or 1 in M once seen by a camera; in a raid, a patrol's. */
export function wanderCheck(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const crawl = w.crawl as Crawl;
  if (crawl.raid) {
    patrolCheck(ctx, w, rng);
    return;
  }
  // A level the hacker sealed keeps wanderers out (Sam's call, Networks).
  if (crawl.fight || sealedLevel(w, crawl.site, crawl.level)) return;
  const r = ctx.crawl.rules;
  if (!encounterCheck(rng, crawl.alerted ? r.alertOdds : r.wanderOdds)) return;
  const site = crawlSite(ctx, crawl.site);
  const foes = site.wanderers[
    weightedPick(
      rng,
      site.wanderers.map((e) => e.weight),
    )
  ] as WastesEncounter;
  crawl.fight = { key: null, foes, sentry: null, rung: null, count: groupSize(rng, foes) };
  addLog(w, 'Footsteps: something is coming.');
}

/**
 * Damage to an operator outside a fight. At 0 HP the Frail die (2.5.1); others get one try at
 * stabilizing from the best medic, coming to on 1 HP and Frail, or die.
 */
export function harm(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  id: string,
  damage: number,
): void {
  const o = w.crew.find((x) => x.id === id);
  if (!o || damage <= 0) return;
  if (o.hp > damage) {
    replaceOperator(w, id, (x) => ({ ...x, hp: x.hp - damage }));
    return;
  }
  const frail = w.frail.some((f) => f.id === id);
  const medics = walkers(w).filter((x) => x.id !== id && x.skills.heal !== undefined);
  const top = Math.max(...medics.map((x) => x.skills.heal as number));
  const medic = medics.find((x) => x.skills.heal === top);
  // Arcane Skill in Heal stands in for the medkit (6.3.1.1).
  const kit =
    medic !== undefined &&
    (medic.inventory.some((i) => i.kind === 'gear' && MEDKITS.includes(i.id)) ||
      artSkillBonus(ctx.data, medic, 'heal', ctx.rules.mods) > 0);
  // 6.3.1.1 Refulgent Vitality: stable at once.
  if (!frail && hasArt(ctx.data, o, 'refulgent-vitality', ctx.rules.mods)) {
    replaceOperator(w, id, (x) => ({ ...x, hp: 1 }));
    w.frail = [...w.frail, { id, tried: false }];
    addLog(w, `${o.name} goes down, and their flesh knits. ${o.name} is Frail.`);
    return;
  }
  // 3.3.4 Biostabilizing: the suit's one try comes before the medic's.
  const suit = frail ? null : armorModEffects(ctx.rules.mods, wornMods(o)).biomonitor;
  if (suit) {
    const works = triesDrugs(rng, suit);
    replaceOperator(w, id, (x) => suitTried(works ? { ...x, hp: 1 } : x, suit));
    if (works) {
      w.frail = [...w.frail, { id, tried: false }];
      addLog(w, `${o.name} goes down, and their suit stabilizes them. ${o.name} is Frail.`);
      return;
    }
    addLog(w, `${o.name} goes down, and their suit’s trauma drugs do nothing.`);
  }
  const saved =
    !frail &&
    medic !== undefined &&
    cwnSkillCheck(
      rng,
      medic.skills.heal as number,
      Math.max(
        ...(['int', 'dex'] as const).map(
          (a) => operatorSheet(ctx.data, ctx.rules, medic).modifiers[a],
        ),
      ) + artSkillBonus(ctx.data, medic, 'heal', ctx.rules.mods),
      cwnStabilizeDifficulty(0, kit),
    ).success;
  if (saved) {
    replaceOperator(w, id, (x) => ({ ...x, hp: 1 }));
    w.frail = [...w.frail, { id, tried: false }];
    addLog(w, `${o.name} goes down, and ${medic.name} stabilizes them. ${o.name} is Frail.`);
    return;
  }
  loseOperator(w, id);
  addLog(w, `${o.name} is dead.`);
  afterLoss(w);
  shedFuel(ctx, w);
}

/** A trap goes off on an operator: its damage, an Evasion save for half (2.3.0). */
export function springTrap(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  trap: CrawlTrap,
  id: string,
): void {
  // Traps go off on the lead or on whoever was disarming them: always a living operator.
  const o = w.crew.find((x) => x.id === id) as WastesWorld['crew'][number];
  const evasion = operatorSheet(ctx.data, ctx.rules, o).numbers.saves.evasion;
  const saved = cwnSave(rng, evasion).success;
  const damage = trapDamage(Math.max(0, roll(rng, trap.damage).total), saved);
  addLog(
    w,
    `A ${trap.name.toLowerCase()} goes off on ${o.name}${saved ? ', who dodges the worst of it' : ''}: ${damage} damage.`,
  );
  harm(ctx, w, rng, id, damage);
  if (w.crawl?.raid) raiseAlert(ctx, w, 'The blast carries.');
}
