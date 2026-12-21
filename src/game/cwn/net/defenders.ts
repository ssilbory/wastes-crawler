// A network's defenders and the cyberspace round (vendor/cwn-srd/ 4.1.5, 4.2.3, 4.4.1 Demons and
// their command lines, 4.4.2 watchdogs, 4.2.6 Alert the Network), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes: Networks): two alerts alert the site and send guards to
// the crew; ten rounds make a minute of mission time; a knocked-out hacker wakes ten minutes on.
import type { Operator, WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  absorb,
  ALERTS_TO_TRIGGER,
  avatarDamage,
  BOTCHES_PER_ALERT,
  opposedRoll,
} from '../../../rules/cwn/cyberspace.ts';
import { weightedPick } from '../../../rules/cwn/wastes.ts';
import type { Rng } from '../../../rules/rng.ts';
import { operatorSheet } from '../sheet.ts';
import { addLog, replaceOperator, type WastesContext } from '../wastes/world.ts';
import { afterLoss, loseOperator } from '../wastes/losses.ts';
import { groupSize } from '../wastes/meetings.ts';
import { spend } from '../crawl/hazards.ts';
import { crawlSite, type Crawl, type SiteState } from '../crawl/levels.ts';
import { defendersOf, netAlerted, networkOf, SERVER, type Defender } from './graph.ts';
import { hackerPenalty, jackOut } from './session.ts';
import { shedFuel } from '../wastes/fuel.ts';

const session = (w: WastesWorld) => w.net as NonNullable<WastesWorld['net']>;
const netState = (w: WastesWorld): SiteState['net'] => (w.sites[session(w).site] as SiteState).net;
export const hackerOf = (w: WastesWorld): Operator =>
  w.crew.find((o) => o.id === session(w).hacker) as Operator;

/** The defenders up and acting: not fragged or knocked out, with their hit points left. */
export function activeDefenders(
  ctx: WastesContext,
  w: WastesWorld,
): (Defender & { left: number })[] {
  const s = session(w);
  const state = netState(w);
  const net = networkOf(ctx, s.site) as NonNullable<ReturnType<typeof networkOf>>;
  return defendersOf(ctx, net)
    .filter((d) => state.fragged[d.key] === undefined)
    .map((d) => ({ ...d, left: d.hp - (state.damage[d.key] ?? 0) }));
}

/** One Alert the Network (4.2.6); the second sets the alert off: the site is alerted, guards come. */
export function raiseAlert(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const state = netState(w);
  state.alertSteps += 1;
  if (state.alertSteps !== ALERTS_TO_TRIGGER) return;
  const crawl = w.crawl as Crawl;
  crawl.alerted = true;
  addLog(w, 'The network raises the alarm. Guards are coming.');
  if (crawl.fight) return;
  const site = crawlSite(ctx, crawl.site);
  const foes = site.wanderers[
    weightedPick(
      rng,
      site.wanderers.map((e) => e.weight),
    )
  ] as WastesEncounter;
  crawl.fight = { key: null, foes, sentry: null, rung: null, count: groupSize(rng, foes) };
}

/** 4.1.4: a botched check; every second one counts as an Alert the Network. */
export function botch(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const state = netState(w);
  state.botches += 1;
  if (state.botches % BOTCHES_PER_ALERT === 0) raiseAlert(ctx, w, rng);
}

/** The hacker's opposed Int/Program roll in cyberspace, with their penalties. */
export function hackerRoll(ctx: WastesContext, w: WastesWorld, rng: Rng): number {
  const o = hackerOf(w);
  const int = operatorSheet(ctx.data, ctx.rules, o).modifiers.int;
  return opposedRoll(rng, int + (o.skills.program ?? -1) + hackerPenalty(w, session(w), o));
}

/**
 * A defender runs Stun Avatar on the hacker: on beating their opposed roll, 1d10 per skill level
 * comes off the deck's Shielding, then real hit points; at 0 they're out for ten minutes (4.1.5).
 * Kill Avatar on an unconscious hacker kills them outright (4.3.4).
 */
export function attackHacker(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  d: Defender,
  kill: boolean,
): void {
  const s = session(w);
  const o = hackerOf(w);
  if (kill) {
    loseOperator(w, o.id);
    addLog(
      w,
      `The ${d.name} runs Kill Avatar on ${o.name}, helpless in the net. ${o.name} is dead.`,
    );
    afterLoss(w);
    shedFuel(ctx, w);
    return;
  }
  if (opposedRoll(rng, d.skill + d.int) <= hackerRoll(ctx, w, rng)) {
    s.log.push(`The ${d.name}'s Stun misses.`);
    return;
  }
  const hit = absorb(s.shield, avatarDamage(rng, d.skill));
  s.shield = hit.shield;
  const hp = Math.max(0, o.hp - hit.hp);
  replaceOperator(w, o.id, (x) => ({ ...x, hp }));
  s.log.push(`The ${d.name} stuns ${o.name}: ${hit.hp} to hit points.`);
  if (hp === 0) {
    s.outUntil = (w.crawl as Crawl).minutes + ctx.networks.rules.unconsciousMinutes;
    addLog(w, `${o.name} is knocked out in the net.`);
  }
}

/** Each defender in the hacker's node acts on its first command line that applies (4.4.1.1). */
function defendersAct(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const s = session(w);
  if (s.node !== SERVER) return;
  for (const d of activeDefenders(ctx, w)) {
    if (!w.net) return;
    const out = s.outUntil !== null;
    const line = d.lines.find(
      (l) =>
        (l === 'alert' && !netAlerted(netState(w))) ||
        (l === 'stun' && !out) ||
        (l === 'kill-unconscious' && out),
    );
    if (line === 'alert') {
      s.log.push(`The ${d.name} alerts the network.`);
      raiseAlert(ctx, w, rng);
    } else if (line) attackHacker(ctx, w, rng, d, line === 'kill-unconscious');
  }
}

/**
 * Ends the round: the defenders act, a Glitch may run out, and every ten rounds a minute of mission
 * time passes (with its wandering-foe checks). Fragged Demons reboot and a knocked-out hacker wakes
 * on 1 HP, jacked out, once their minutes are up.
 */
export function endRound(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  if (!w.net) return 'no one is jacked in';
  defendersAct(ctx, w, rng);
  if (!w.net) return null;
  const s = w.net;
  s.round += 1;
  s.main = false;
  s.move = false;
  s.free = false;
  s.running = s.running.filter((r) => r.until === null || r.until >= s.round);
  if ((s.round - 1) % ctx.networks.rules.roundsPerMinute === 0) spend(ctx, w, rng, 1);
  const crawl = w.crawl as Crawl;
  const state = netState(w);
  for (const [key, until] of Object.entries(state.fragged)) {
    if (until > crawl.minutes) continue;
    state.fragged = Object.fromEntries(Object.entries(state.fragged).filter(([k]) => k !== key));
    state.damage = Object.fromEntries(Object.entries(state.damage).filter(([k]) => k !== key));
  }
  if (s.outUntil !== null && crawl.minutes >= s.outUntil) {
    const o = hackerOf(w);
    replaceOperator(w, o.id, (x) => ({ ...x, hp: 1 }));
    addLog(w, `${o.name} comes to on 1 HP.`);
    jackOut(w);
  }
  return null;
}

/** Lets the rounds run while the hacker is out cold, until they wake or worse. */
export function waitOut(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  if (w.net?.outUntil === null || !w.net) return 'the hacker isn’t out';
  for (let i = 0; i < 1000 && w.net?.outUntil !== null && w.net; i++) endRound(ctx, w, rng);
  return null;
}
