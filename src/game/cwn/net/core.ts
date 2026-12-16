// The quiet way to beat the Warden (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: The
// Warden core): a node for the core in Site Zero's network, finished by Sabotage Machine (vendor/
// cwn-srd/ 4.3.3 Machine, 4.3.4 Sabotage) against the site's security plus the core's bonus (4.2.5).
// A miss wakes the core and its guards; a hit wins as smashing it would.
import type { CrawlFeature, SiteNetwork, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { ALERTS_TO_TRIGGER, securityDifficulty } from '../../../rules/cwn/cyberspace.ts';
import type { Rng } from '../../../rules/rng.ts';
import { takeLoot } from '../crawl/act.ts';
import { groupSize } from '../wastes/meetings.ts';
import { beatBoss, bossFight, checkCleared, rungOf } from '../crawl/ladder.ts';
import { featureKey, here, type Crawl, type SiteState } from '../crawl/levels.ts';
import { syncJobs } from '../jobs/progress.ts';
import { haul } from '../wastes/encounters.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { netAlerted } from './graph.ts';

type Boss = Extract<CrawlFeature, { kind: 'boss' }>;
const session = (w: WastesWorld) => w.net as NonNullable<WastesWorld['net']>;
const stateOf = (w: WastesWorld): SiteState => w.sites[session(w).site] as SiteState;

/** The core's difficulty: the site's security plus the core's bonus, +1 once alerted (4.2.5). */
export const coreDifficulty = (ctx: WastesContext, w: WastesWorld, net: SiteNetwork): number =>
  securityDifficulty(
    net.security + ctx.networks.rules.coreBonus,
    netAlerted(stateOf(w).net),
    false,
  );

/** Why the core can't be hacked now, or null. */
export function coreProblem(w: WastesWorld, key: string): string | null {
  if (stateOf(w).done.includes(key)) return 'the core is already dead';
  return (w.crawl as Crawl).fight ? 'the crew has a fight on its hands' : null;
}

/**
 * Sabotage Machine lands or misses on the core. A miss raises the network's alarm and wakes the
 * core and its guards on the crew; a hit beats the rung: its loot, the guards' leavings, the
 * experience, and the intel, as a fought win gives.
 */
export function hackCore(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  key: string,
  success: boolean,
): string {
  const s = session(w);
  const h = here(ctx, w);
  const site = stateOf(w);
  const level = h.levels[s.level] as (typeof h.levels)[number];
  const boss = level.features.find((f) => featureKey(s.level, f) === key) as Boss;
  if (!success) {
    site.net.alertSteps = Math.max(site.net.alertSteps, ALERTS_TO_TRIGGER);
    (w.crawl as Crawl).alerted = true;
    (w.crawl as Crawl).fight = bossFight(ctx, rng, s.level, boss);
    addLog(w, 'The core wakes, and its guards turn as one.');
    return 'Sabotage Machine trips the core’s alarms. It wakes, and its guards come for the crew.';
  }
  const rung = rungOf(ctx, boss.rung);
  site.done.push(key);
  site.net.devices[key] = { state: 'sabotaged' };
  const got = haul(ctx, w, rung.guards, groupSize(rng, rung.guards), rng);
  addLog(
    w,
    `The core goes dark and its guards stand down; the crew strips them for ${got.bullets} bullets, ${got.scrap} scrap, and ${got.fuel} fuel.`,
  );
  takeLoot(ctx, w, rng, rung.loot);
  beatBoss(ctx, w, rung.id, rng, true);
  checkCleared(ctx, w, rng);
  syncJobs(ctx, w, rng);
  return 'Sabotage Machine burns through the core. The Warden goes dark.';
}
