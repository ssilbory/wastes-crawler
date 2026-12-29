// Fights inside a crawl site (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Crawl sites):
// the crew on foot with their drones against placed foes, wanderers, or a sentry gun (a fixed mount),
// all close; and what a won fight leaves.
import type {
  CrawlSentry,
  Creature,
  CwnData,
  CwnWeapon,
  LadderRung,
  Npc,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { suppressing } from '../../../rules/cwn/fire.ts';
import type { Rng } from '../../../rules/rng.ts';
import { layGround } from '../combat/ground.ts';
import { startBattle } from '../combat/round.ts';
import { base } from '../combat/setup.ts';
import type { Battle, Combatant, CombatWeapon } from '../combat/types.ts';
import { syncJobs } from '../jobs/progress.ts';
import { bringBackCrew } from '../wastes/aftermath.ts';
import { spoils } from '../wastes/spoils.ts';
import { creatureGroup } from '../combat/creatures.ts';
import { npcCombatant } from '../combat/foes.ts';
import { bringBackPassengers } from '../wastes/parting.ts';
import { ledBy } from '../wastes/groups.ts';
import { footFoes } from '../wastes/road-fight.ts';
import { shedFuel } from '../wastes/fuel.ts';
import { crewSide, guardSide } from '../wastes/party-side.ts';
import { crawlFightKeys, noteBeaten, noteMet } from '../wastes/known-foes.ts';
import { takeLoot } from './act.ts';
import { beatBoss, checkCleared, rungOf } from './ladder.ts';
import { beaten, nextFight } from '../wastes/rig-fights.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { featureKey, fightGroups, here, walkers, type Crawl, type SiteState } from './levels.ts';
import { jackOut } from '../net/session.ts';
import { networkOf } from '../net/graph.ts';
import { afterRaidWin, alarmPlan, countLosses } from './raid-fight.ts';

/** A sentry gun: a machine that can't move, firing its mounted weapon at its own bonus. */
export function sentryCombatant(data: CwnData, s: CrawlSentry): Combatant {
  const w = data.weapons.find((x) => x.id === s.weapon) as CwnWeapon;
  const gun: CombatWeapon = {
    id: w.id,
    name: w.name,
    melee: false,
    hit: s.hit,
    damage: w.damage as CombatWeapon['damage'],
    damageBonus: 0,
    shockBonus: 0,
    shock: null,
    trauma: w.trauma,
    traumaBonus: 0,
    vsMachines: w.vsMachines,
    heavy: w.category === 'heavy',
    mounted: false,
    nonLethal: w.nonLethal,
    range: w.range,
    twoHanded: false,
    burst: w.burst,
    ...suppressing(w),
    magazine: null,
    loaded: null,
    quickReload: false,
  };
  return {
    ...base(s.id, s.name, 'enemy', 'machine', 'close'),
    look: { from: 'sentry', id: s.id },
    hp: s.hp,
    maxHp: s.hp,
    soak: 0,
    rangedAc: s.ac,
    meleeAc: s.ac,
    traumaTarget: s.traumaTarget,
    weapons: [gun],
    attacksPerAction: 1,
    spareRounds: null,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: null,
    physicalSave: 15,
    luckSave: 15,
    hasMedkit: false,
    ignoresMeleeShock: true,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: false,
    fixed: true,
    hackable: false,
  };
}

/** The site's drone-hacking watchdog, if its network has one (Sam's call: the Warden). */
function wardenOf(ctx: WastesContext, site: string): Battle['warden'] {
  const net = networkOf(ctx, site);
  const dog = net?.hacksDrones
    ? ctx.data.watchdogs.find((d) => d.id === net.watchdog?.watchdog)
    : undefined;
  return dog ? { skill: dog.program, int: dog.int } : null;
}

/** A rung's boss, under its own name, with any spirits it brings. */
function bossSide(ctx: WastesContext, boss: NonNullable<LadderRung['boss']>): Combatant[] {
  const as = { id: 'boss', name: boss.name, boss: true };
  if ('npc' in boss) {
    const npc = ctx.data.npcs.find((n) => n.id === boss.npc) as Npc;
    return [{ ...npcCombatant(ctx.data, npc, 99, 'close'), ...as }];
  }
  const creature = ctx.content.creatures.find((c) => c.id === boss.creature) as Creature;
  return creatureGroup(ctx.data, ctx.rules, creature, 99, 'close', as);
}

/** The crew and their drones on foot, close, against what waits. */
export function beginCrawlFight(ctx: WastesContext, w: WastesWorld, rng: Rng): Battle {
  const fight = (w.crawl as Crawl).fight;
  if (!fight) throw new Error('no fight');
  // At full alert the camp comes in the plan's waves instead.
  const alarm = fight.raid?.kind === 'alarm';
  const foes = [
    ...(alarm ? [] : fightGroups(fight)).flatMap((g, i) =>
      ledBy(footFoes(ctx, g.foes, g.count, 'close'), i === 0 ? fight.leads : undefined),
    ),
    ...(fight.sentry
      ? [
          sentryCombatant(
            ctx.data,
            ctx.crawl.sentries.find((s) => s.id === fight.sentry) as CrawlSentry,
          ),
        ]
      : []),
  ];
  const boss = fight.rung ? rungOf(ctx, fight.rung).boss : null;
  if (boss) foes.unshift(...bossSide(ctx, boss));
  if (!fight.counted) noteMet(w, crawlFightKeys(ctx, fight));
  fight.counted = true;
  // A hacker with the crew jacks out to fight; one left behind isn't in it (Sam's calls, Networks).
  if (w.net && !(w.crawl as Crawl).hacker) jackOut(w);
  const crew = crewSide(ctx, { ...w, crew: walkers(w) }, 'close', false);
  // Sentry guns held with Hijack fight for the crew (4.3.4).
  const held = (w.net?.running ?? [])
    .filter(
      (r) =>
        r.verb === 'hijack' &&
        r.node.startsWith(`${(w.crawl as Crawl).level}:`) &&
        r.node.endsWith(':sentry'),
    )
    .map((r) => {
      const level = here(ctx, w).level;
      const f = level.features.find((x) => featureKey((w.crawl as Crawl).level, x) === r.node);
      const s = ctx.crawl.sentries.find(
        (x) => f?.kind === 'sentry' && x.id === f.sentry,
      ) as CrawlSentry;
      return { ...sentryCombatant(ctx.data, s), id: `held-${r.node}`, side: 'party' as const };
    });
  const guards = guardSide(ctx, w, 'close', false);
  const b = startBattle(
    rng,
    [...crew, ...guards, ...held, ...foes],
    undefined,
    fight.raid?.first ? 'enemy' : undefined,
    alarm ? alarmPlan(ctx, w) : {},
  );
  b.access = { ...w.access };
  b.warden = wardenOf(ctx, (w.crawl as Crawl).site);
  return layGround(b, rng, ctx.rules, 'tunnel', fight.rung);
}

/**
 * The crew comes back from the fight (aftermath.ts); won, the foes leave their bullets, scrap,
 * and fuel and the placed foes or sentry are gone for this stocking. Beaten, the crew is lost.
 */
export function endCrawlFight(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  const crawl = w.crawl as Crawl;
  const fight = crawl.fight as NonNullable<Crawl['fight']>;
  if (crawl.raid) countLosses(w, crawl.raid, b);
  bringBackCrew(w, b, rng);
  // A party all dead left play to those at the rig (losses.ts).
  if (w.over || !w.crawl) return;
  bringBackPassengers(ctx, w, b, rng);
  shedFuel(ctx, w);
  crawl.fight = null;
  if (b.winner === 'party') {
    if (!b.escaped) noteBeaten(w, crawlFightKeys(ctx, fight));
    if (fight.key) (w.sites[crawl.site] as SiteState).done.push(fight.key);
    if (fight.foes)
      spoils(
        ctx,
        w,
        b,
        fight.foes,
        rng,
        fight.also?.map((g) => g.foes),
      );
    else addLog(w, 'The sentry gun is scrap.');
    if (fight.rung) {
      takeLoot(ctx, w, rng, rungOf(ctx, fight.rung).loot);
      beatBoss(ctx, w, fight.rung, rng);
    }
    if (crawl.raid) afterRaidWin(ctx, w, rng, fight);
    else checkCleared(ctx, w, rng);
    syncJobs(ctx, w, rng);
    return;
  }
  // Walkers who all died leave a hacker who sat the fight out, and play goes on (afterLoss).
  const fought = w.crew.some((o) => b.combatants.some((c) => c.id === o.id));
  if (b.winner === 'enemy' && fought) {
    w.crawl = null;
    beaten(ctx, w, w.away, true, false);
    nextFight(ctx, w, rng);
  }
}
