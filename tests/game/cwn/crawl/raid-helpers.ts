import type {
  CrawlFeature,
  Operator,
  WastesWorld,
} from '../../../../src/data/schemas/cwn/index.ts';
import { findHideout } from '../../../../src/game/cwn/crawl/hideout-site.ts';
import { here, type Crawl } from '../../../../src/game/cwn/crawl/levels.ts';
import { raidCamp } from '../../../../src/game/cwn/crawl/raid-camp.ts';
import type { Raid } from '../../../../src/game/cwn/crawl/raid.ts';
import { footFuelMost } from '../../../../src/game/cwn/wastes/fuel.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { viewOf } from '../../../../src/game/cwn/wastes/map.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { neighbors } from '../../../../src/rules/hex.ts';
import { ahead, FACINGS, turn, type Cell } from '../../../../src/rules/grid.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, operator } from '../wastes/helpers.ts';
import { lead } from './helpers.ts';

/** The first map's first camp: the Chrome Jackals', a motorcycle, six defenders. */
export const JACKALS = 'chrome-jackals-camp';

export const campOf = (id = JACKALS) => {
  const found = findHideout(ctx, id);
  if (!found) throw new Error(`no camp ${id}`);
  return found;
};

/** A skilled lead and a green hand, the rig parked next door and the party on foot at the camp. */
export function byCamp(
  opts: { id?: string; night?: boolean; ops?: Operator[]; known?: boolean } = {},
): WastesWorld {
  const { id = JACKALS, night = true, ops = [lead(), operator('b', { skills: {} })] } = opts;
  const { hideout: h, map } = campOf(id);
  const w = newWastesWorld(ctx, ops, createRng('camp'));
  w.map = map.id;
  const view = viewOf(ctx.content, map.id);
  w.position = neighbors(h).find(
    (x) => view.inside(x) && view.passable(x) && !view.site(x),
  ) as WastesWorld['position'];
  w.stash.bullets = 100;
  const fuel = Math.min(4, footFuelMost(ctx, w, []));
  if (leaveRig(ctx, w, { stay: [], bullets: 50, fuel })) throw new Error('can’t leave the rig');
  w.position = { col: h.col, row: h.row };
  if (opts.known !== false) w.leads = [id];
  // Six defenders, whatever the shipped count: the waves and pools below are counted from six.
  w.hideouts[id] = { taken: false, defendersLeft: 6, ran: false };
  w.steps = night ? ctx.content.raids.nightStep : 1;
  return w;
}

/** The party inside the camp, the raid begun. */
export function raiding(opts: Parameters<typeof byCamp>[0] = {}): WastesWorld {
  const w = byCamp(opts);
  const why = raidCamp(ctx, w);
  if (why) throw new Error(why);
  return w;
}

export const crawlOf = (w: WastesWorld): Crawl => w.crawl as Crawl;
export const raidOf = (w: WastesWorld): Raid => crawlOf(w).raid as Raid;

/** The camp's features of a kind on its one level. */
export const featuresOf = <K extends CrawlFeature['kind']>(w: WastesWorld, kind: K) =>
  here(ctx, w).level.features.filter(
    (f): f is Extract<CrawlFeature, { kind: K }> => f.kind === kind,
  );

/** Stands the party on a square without walking there. */
export function standAt(w: WastesWorld, at: { x: number; y: number }): void {
  crawlOf(w).at = { ...at };
}

/** Stands the party next to a square, facing it through an open side, ready to step in. */
export function besideSquare(w: WastesWorld, to: Cell): void {
  const h = here(ctx, w);
  const side = FACINGS.find(
    (f) => h.map.edge(to, f) === 'open' && h.map.inBounds(ahead(to, f)),
  ) as (typeof FACINGS)[number];
  crawlOf(w).at = ahead(to, side);
  crawlOf(w).facing = turn(side, 'around');
}
