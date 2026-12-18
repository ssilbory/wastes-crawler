// A raid on a raider camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Raider camps): the
// camp's alert, its patrols by the alert table each 10 minutes of mission time (vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 2.1.3), the party's worst sneaker against the defenders at
// each patrol and bunk (2.3.4), striking first (2.4.2.2), and the whole camp at full alert.
import type {
  CrawlFeature,
  Hideout,
  RaidRules,
  WastesEncounter,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { CWN_UNTRAINED_CHECK, cwnPcWinsOpposed } from '../../../rules/cwn/core.ts';
import { canSurprise, FULL_ALERT, roused, sneakModifier } from '../../../rules/cwn/raids.ts';
import { encounterCheck } from '../../../rules/cwn/wastes.ts';
import { roll, rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { artSkillBonus } from '../graced.ts';
import { operatorSheet } from '../sheet.ts';
import { foeName, foeSkill, groupSize } from '../wastes/meetings.ts';
import { partyGuards } from '../wastes/party.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { findHideout } from './hideout-site.ts';
import { featureKey, walkers, type Crawl, type Here } from './levels.ts';

export type Raid = NonNullable<Crawl['raid']>;
type Fight = NonNullable<Crawl['fight']>;

/** How the camp stands at each alert. */
export const ALERT_WORDS = ['asleep', 'stirring', 'awake', 'up in arms'] as const;

/** The raid under way and the camp it's on; the caller knows there is one. */
export function raidHere(ctx: WastesContext, w: WastesWorld): { raid: Raid; hideout: Hideout } {
  const raid = (w.crawl as Crawl).raid as Raid;
  const { hideout } = findHideout(ctx, raid.hideout) as NonNullable<ReturnType<typeof findHideout>>;
  return { raid, hideout };
}

/** Whether a raid's vehicle still stands parked: not driven off, and not taken. */
export const vehicleParked = (crawl: Pick<Crawl, 'raid'>): boolean =>
  crawl.raid !== null && crawl.raid.runnerAt !== null && crawl.raid.ride === null;

/** Why the party can't walk on: it's in the stolen vehicle while defenders are left. */
export function inVehicle(ctx: WastesContext, w: WastesWorld): string | null {
  const raid = w.crawl?.raid;
  return raid?.ride && raid.pool > 0
    ? 'the party is in the vehicle: drive it to the rig, or leave it'
    : null;
}

/** Notes the camp's defenders left and any change to it in the world, for after the raid. */
export function noteHideout(
  w: WastesWorld,
  raid: Raid,
  patch: Partial<WastesWorld['hideouts'][string]> = {},
): void {
  const old = w.hideouts[raid.hideout] ?? { taken: false, defendersLeft: raid.pool, ran: false };
  w.hideouts = { ...w.hideouts, [raid.hideout]: { ...old, defendersLeft: raid.pool, ...patch } };
}

const twoDice = (rng: Rng): number => rollDice(rng, 2, 6).reduce((a, b) => a + b, 0);

/** The party's worst sneaker: each operator's Dex/Sneak, each hired guard's +0 (2.3.2). */
export function worstSneak(ctx: WastesContext, w: WastesWorld): { name: string; bonus: number } {
  const ops = walkers(w).map((o) => ({
    name: o.name,
    bonus:
      (o.skills.sneak ?? CWN_UNTRAINED_CHECK) +
      operatorSheet(ctx.data, ctx.rules, o).modifiers.dex +
      artSkillBonus(ctx.data, o, 'sneak', ctx.rules.mods),
  }));
  const guards = partyGuards(w).map((g) => ({ name: g.name, bonus: 0 }));
  return [...ops, ...guards].reduce((a, b) => (b.bonus < a.bonus ? b : a));
}

/** 2.3.4: the worst sneaker against the defenders' 2d6 + skill, as the watch's are; ties go to the party. */
export function sneaks(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  foes: WastesEncounter,
): boolean {
  const { alert } = (w.crawl as Crawl).raid as Raid;
  const party = twoDice(rng) + worstSneak(ctx, w).bonus + sneakModifier(alert);
  return cwnPcWinsOpposed(party, twoDice(rng) + foeSkill(ctx, foes));
}

/** The whole camp, coming in waves (raid-fight.ts builds them). */
function alarmFight(raid: Raid, hideout: Hideout): Fight {
  return {
    key: null,
    foes: hideout.foes,
    sentry: null,
    rung: null,
    count: raid.pool,
    raid: { kind: 'alarm', sneaked: false, first: false },
  };
}

/**
 * Full alert: a fight with defenders waiting becomes the whole camp's; with none waiting, it
 * comes now. Another fight (a sentry gun's) goes first, and the camp after it (raid-fight.ts).
 */
export function sound(ctx: WastesContext, w: WastesWorld): void {
  const crawl = w.crawl as Crawl;
  const { raid, hideout } = raidHere(ctx, w);
  if (raid.pool === 0 || raid.ride || (crawl.fight && !crawl.fight.raid)) return;
  crawl.fight = alarmFight(raid, hideout);
  addLog(w, 'Shouts and engines: the whole camp is coming.');
}

/** Something rouses the camp a step. */
export function raiseAlert(ctx: WastesContext, w: WastesWorld, why: string): void {
  const raid = (w.crawl as Crawl).raid as Raid;
  if (raid.alert === FULL_ALERT) return;
  raid.alert = roused(raid.alert);
  addLog(w, `${why} The camp is ${ALERT_WORDS[raid.alert]}.`);
  if (raid.alert === FULL_ALERT) sound(ctx, w);
}

/** A fight with defenders begins, which rouses the camp. */
function joinBattle(ctx: WastesContext, w: WastesWorld, fight: Fight): void {
  (w.crawl as Crawl).fight = fight;
  raiseAlert(ctx, w, 'Guns come out.');
}

/** Defenders met: unseen, the party may choose; seen, it's a fight. */
function meet(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  kind: 'patrol' | 'bunk',
  count: number,
  key: string | null,
): void {
  const { raid, hideout } = raidHere(ctx, w);
  const sneaked = sneaks(ctx, w, rng, hideout.foes);
  const fight = { key, foes: hideout.foes, sentry: null, rung: null, count };
  const who = `${count} × ${foeName(ctx, hideout.foes)}`;
  const at = kind === 'patrol' ? `A patrol, ${who},` : `${who} in their bunks`;
  if (sneaked) {
    (w.crawl as Crawl).fight = { ...fight, raid: { kind, sneaked, first: false } };
    addLog(w, `${at} ${raid.alert >= 2 ? 'are awake, but haven’t' : 'haven’t'} seen the party.`);
    return;
  }
  addLog(w, `${at} see the party.`);
  joinBattle(ctx, w, { ...fight, raid: { kind, sneaked, first: false } });
}

/** Each 10 minutes in a raid: a patrol on the alert table's odds, never once the camp is up in arms. */
export function patrolCheck(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const crawl = w.crawl as Crawl;
  const raid = crawl.raid as Raid;
  if (crawl.fight || raid.ride || raid.alert === FULL_ALERT || raid.pool === 0) return;
  const p = ctx.content.raids.patrols[raid.alert] as RaidRules['patrols'][number];
  if (!encounterCheck(rng, p.odds)) return;
  const size = typeof p.count === 'number' ? p.count : Math.max(1, roll(rng, p.count).total);
  meet(ctx, w, rng, 'patrol', Math.min(raid.pool, size), null);
}

/** Stepping onto a bunk: its sleepers, as many as the camp has left. */
export function bunkAt(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  h: Here,
  f: Extract<CrawlFeature, { kind: 'foes' }>,
): void {
  const key = featureKey(h.crawl.level, f);
  const raid = h.crawl.raid as Raid;
  // Up in arms, the camp's defenders are all out after the party, not in their bunks.
  if (raid.alert === FULL_ALERT && raid.pool > 0) {
    sound(ctx, w);
    return;
  }
  const count = Math.min(raid.pool, groupSize(rng, f.foes));
  if (count > 0) {
    meet(ctx, w, rng, 'bunk', count, key);
    return;
  }
  h.state.done.push(key);
  addLog(w, 'The bunks here are empty.');
}

/** A camera with the party in its line, each once, rouses the camp. */
export function cameraSees(
  ctx: WastesContext,
  w: WastesWorld,
  h: Here,
  watched: readonly CrawlFeature[],
): void {
  const keys = watched
    .filter((f) => f.kind === 'camera')
    .map((f) => featureKey(h.crawl.level, f))
    .filter((k) => !h.state.spotted.includes(k));
  if (keys.length === 0) return;
  h.state.spotted.push(...keys);
  raiseAlert(ctx, w, 'A camera turns to follow the party.');
}

/** Strikes at defenders who haven't seen the party: first, with a free round, while the camp sleeps. */
export function strikeFirst(ctx: WastesContext, w: WastesWorld): string | null {
  const fight = w.crawl?.fight;
  if (!fight?.raid?.sneaked) return 'they’ve seen the party';
  const { alert } = (w.crawl as Crawl).raid as Raid;
  joinBattle(ctx, w, {
    ...fight,
    raid: { ...fight.raid, sneaked: false, first: canSurprise(alert) },
  });
  return null;
}

/** Lets defenders who haven't seen the party be. */
export function slipPast(w: WastesWorld): string | null {
  const fight = w.crawl?.fight;
  if (!fight?.raid?.sneaked) return 'they’ve seen the party';
  (w.crawl as Crawl).fight = null;
  addLog(
    w,
    fight.raid.kind === 'patrol' ? 'The patrol goes by.' : 'The party slips past the bunks.',
  );
  return null;
}
