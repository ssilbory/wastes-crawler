// The boss ladder (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Bosses): each boss beaten
// pays experience (vendor/cwn-srd/ 2.7.0) and leaves intel that shows the next boss's site; the
// top rung is the rogue AI. Clearing a site's foes pays too.
import type {
  CrawlFeature,
  LadderRung,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { gainXp } from '../advance.ts';
import { noteLevelUps } from '../wastes/level-ups.ts';
import { findRung, ladderOf } from '../wastes/setting.ts';
import { present } from '../wastes/party.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { groupSize } from '../wastes/meetings.ts';
import { featureKey, levelsOf, siteState, type Crawl } from './levels.ts';
import { crawlSite } from './levels.ts';

export const rungOf = (ctx: WastesContext, id: string): LadderRung =>
  findRung(ctx, id) as LadderRung;

/** Whether a site is on the map yet: hidden ones wait for their rung's intel. */
export const revealed = (w: WastesWorld, site: WastesSite): boolean =>
  site.hiddenUntil === undefined || w.ladder.beaten.includes(site.hiddenUntil);

/** The next boss to hunt, or null once the ladder is climbed. */
export const nextRung = (ctx: WastesContext, w: WastesWorld): LadderRung | null =>
  ladderOf(ctx, w).rungs.find((r) => !w.ladder.beaten.includes(r.id)) ?? null;

/** Whether the whole ladder has fallen. */
export const won = (ctx: WastesContext, w: WastesWorld): boolean => nextRung(ctx, w) === null;

/** Experience for the whole crew, or the group there to earn it, and any levels it brings. */
export function award(ctx: WastesContext, w: WastesWorld, xp: number, rng: Rng, why: string): void {
  const crew = w.crew;
  const earners = present(w);
  const before = new Map(crew.map((o) => [o.id, o.level]));
  w.crew = crew.map((o) => (earners.includes(o) ? gainXp(ctx.data, ctx.rules, o, xp, rng) : o));
  addLog(w, `The ${w.away ? 'party' : 'crew'} earns ${xp} experience for ${why}.`);
  for (const o of w.crew)
    if (o.level > (before.get(o.id) as number)) addLog(w, `${o.name} reaches level ${o.level}!`);
  noteLevelUps(w, crew);
}

/** The fight a rung's boss (or core) and its guards give, waking on a level. */
export function bossFight(
  ctx: WastesContext,
  rng: Rng,
  level: number,
  boss: Extract<CrawlFeature, { kind: 'boss' }>,
): NonNullable<Crawl['fight']> {
  const rung = rungOf(ctx, boss.rung);
  return {
    key: featureKey(level, boss),
    foes: rung.guards,
    sentry: rung.core,
    rung: rung.id,
    count: groupSize(rng, rung.guards),
    ...(rung.also && {
      also: rung.also.map((foes) => ({ foes, count: groupSize(rng, foes) })),
    }),
  };
}

/** A boss falls: experience, the intel, and the next site shown. A core can be hacked dead (7d). */
export function beatBoss(
  ctx: WastesContext,
  w: WastesWorld,
  rungId: string,
  rng: Rng,
  quiet = false,
): void {
  const rung = rungOf(ctx, rungId);
  w.ladder = { ...w.ladder, beaten: [...w.ladder.beaten, rungId] };
  addLog(w, rung.intel);
  award(
    ctx,
    w,
    ctx.ladder.xp.boss,
    rng,
    rung.boss
      ? `beating ${rung.boss.name}`
      : quiet
        ? 'shutting down the core'
        : 'smashing the core',
  );
}

/** Once every foe, sentry, and boss in a site is beaten this stocking, the crew is paid for it. */
export function checkCleared(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const crawl = w.crawl as Crawl;
  const site = crawlSite(ctx, crawl.site);
  const state = siteState(ctx, w, site);
  if (state.cleared) return;
  const fights = levelsOf(ctx, w, site).flatMap((l, i) =>
    l.features
      .filter((f) => f.kind === 'foes' || f.kind === 'sentry' || f.kind === 'boss')
      .map((f) => featureKey(i, f)),
  );
  if (!fights.every((k) => state.done.includes(k))) return;
  state.cleared = true;
  award(ctx, w, ctx.ladder.xp.clearedSite, rng, `clearing ${site.name}`);
}

/** The ending has been read: the crew roams on. */
export function seeEnding(w: WastesWorld): void {
  w.ladder = { ...w.ladder, ended: true };
}
