// Starting a Chrome Wastes game: the crew, the rig, and the City Edge (Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: The rig, Money).
import type {
  CrawlContent,
  JobsContent,
  LadderContent,
  NetworkContent,
  CwnData,
  Operator,
  WastesContent,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { WASTES_SCHEMA_VERSION } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import { rngFromState, type Rng } from '../../../rules/rng.ts';
import type { ChromeRules } from '../evaluate.ts';
import type { VehicleStats } from '../vehicles.ts';
import {
  dailyOf,
  factorySlotsOf,
  fittedOf,
  fittedTankOf,
  hostStats,
  loadoutOf,
  tankOf,
  workingOf,
  type Loadout,
} from './chassis.ts';
import { around, viewOf } from './map.ts';
import { builtSeats, checkRig, chipIn, stockSeats } from './rig-design.ts';
import { crewTracks, poolBullets } from './crew-tracks.ts';

/** Everything the wastes read. */
export interface WastesContext {
  data: CwnData;
  rules: ChromeRules;
  content: WastesContent;
  crawl: CrawlContent;
  ladder: LadderContent;
  jobs: JobsContent;
  networks: NetworkContent;
}

/** The rig's chassis.ts helpers, by their older names. */
export const factorySlots = (w: WastesWorld): Set<number> => factorySlotsOf(w.rig);
export const fittedMods = (w: WastesWorld): string[] => fittedOf(w.rig);
export const workingMods = (w: WastesWorld): string[] => workingOf(w, 'rig');
export type RigDesign = Loadout;
export const rigDesign = (ctx: WastesContext, w?: WastesWorld): Loadout => loadoutOf(ctx, w);
export const rigStats = (ctx: WastesContext, w?: WastesWorld, mods?: string[]): VehicleStats =>
  hostStats(ctx, w, 'rig', mods);
export const rigDaily = (ctx: WastesContext, w?: WastesWorld): number => dailyOf(ctx, w);
export const rigTank = (ctx: WastesContext, w?: WastesWorld, mods?: string[]): number =>
  tankOf(ctx, w, 'rig', mods);
export const fittedTank = (ctx: WastesContext, w: WastesWorld): number =>
  fittedTankOf(ctx, w, 'rig');

/** How far the crew sees, in hexes (Sam's call, Sight). */
export const SIGHT = 2;

/** Marks the hexes around the party seen. */
export function explore(world: WastesWorld, ctx: WastesContext): void {
  const view = viewOf(ctx.content, world.map);
  const seen = new Set(world.explored[world.map] ?? []);
  for (const h of around(view, world.position, SIGHT)) seen.add(hexKey(h));
  world.explored[world.map] = [...seen];
}

export function addLog(world: WastesWorld, line: string): void {
  world.log.push(line);
  if (world.log.length > 200) world.log.splice(0, world.log.length - 200);
}

/** Puts an operator back in the crew, by id: a new one, or what `change` makes of them. */
export function replaceOperator(
  w: WastesWorld,
  id: string,
  change: Operator | ((o: Operator) => Operator),
): void {
  w.crew = w.crew.map((o) => (o.id !== id ? o : typeof change === 'function' ? change(o) : change));
}

/** Runs an action on the world with its own dice, or those given, and keeps where they left off. */
export function withDice<T>(w: WastesWorld, act: (w: WastesWorld, rng: Rng) => T, dice?: Rng): T {
  const rng = dice ?? rngFromState(w.rng);
  const out = act(w, rng);
  w.rng = rng.state() as WastesWorld['rng'];
  return out;
}

/**
 * A new game at the start hex with a full tank. The crew's own bullets go into the rig's pool
 * (Sam's call, Ammo), and the world keeps its own copies of the operators. Magic is set here for
 * the whole game, and only a game with it on takes operators made with magic (Sam's calls, Chrome
 * Wastes magic).
 */
export function newWastesWorld(
  ctx: WastesContext,
  operators: readonly Operator[],
  rng: Rng,
  magic = ctx.content.magicByDefault,
  /** The magical world, after its own apocalypse (Sam's call, 8f2), or the wastes. */
  setting: 'wastes' | 'magic' = 'wastes',
  /** The rig the crew built (Sam's call, 9c), or the stock rig. */
  design: RigDesign | null = null,
  /** Build the rig with no budget, the crew paying nothing (Sam's call, 2026-12-09). */
  unlimitedBudget = false,
): WastesWorld {
  if (operators.length === 0) throw new Error('a crew needs at least one operator');
  const magical = operators.find((o) => o.magic);
  if (magical && !magic) throw new Error(`${magical.name} needs a game with magic on`);
  const limit = design ? builtSeats(ctx, design) : stockSeats(ctx);
  if (operators.length > limit) throw new Error(`the rig carries ${limit}`);
  const built = design ? checkRig(ctx, design, operators, unlimitedBudget) : null;
  if (built?.problem) throw new Error(built.problem);
  // Past the budget, the operators pay for the rig from their own cash.
  const paid = built ? chipIn(operators, built.chipIn) : operators;
  const pooled = paid.map(poolBullets);
  const crew = pooled.map((p) => p.operator);
  const bullets = pooled.reduce((s, p) => s + p.bullets, 0);
  const tracks = crewTracks(ctx, crew, 1);
  const stockSeed = rng.int(0, 2 ** 31 - 1);
  const factory = design ? [] : ctx.rules.vehicles.rig.mods;
  const start =
    setting === 'magic' ? (ctx.content.magicStart ?? ctx.content.start) : ctx.content.start;
  const world: WastesWorld = {
    kind: 'chrome-wastes-world',
    version: WASTES_SCHEMA_VERSION,
    magic,
    rng: rng.state() as [number, number, number, number],
    map: start.map,
    position: { col: start.col, row: start.row },
    day: 1,
    steps: 0,
    crew,
    passengers: [],
    freedCaptive: null,
    enlisted: crew.map((o) => o.id),
    rig: {
      hp: built?.stats.hp ?? rigStats(ctx).hp,
      fuel: 0,
      spare: ctx.content.fuel.spareUnits,
      design,
      mods: [...factory],
      factory: [...factory],
      backlog: {},
    },
    stash: {
      bullets,
      scrap: 0,
      components: 0,
      supplies: 0,
      remoteLinks: 0,
      paydata: [],
      cargo: [],
      implants: [],
      magic: [],
      grimoires: [],
      parts: [],
    },
    fleet: [],
    stockSeed,
    crawl: null,
    infected: [],
    net: null,
    quests: {},
    ladder: { beaten: [], ended: false },
    access: tracks.access,
    effort: tracks.effort,
    strain: {},
    spellUses: {},
    summonEffort: tracks.summonEffort,
    spirits: [],
    sites: {},
    leads: [],
    hideouts: {},
    frail: [],
    // 1.7.5: a month of lifestyle comes prepaid.
    living: { paidThrough: ctx.content.living.monthDays, squatting: false },
    cyberCare: tracks.cyberCare,
    explored: {},
    siphoned: {},
    bartered: null,
    searched: null,
    scouted: {},
    scoutedGroups: {},
    dronesFlown: [],
    encounter: null,
    away: null,
    handover: null,
    foes: {},
    levelUps: {},
    log: [],
    over: false,
    campPlan: null,
    modProjects: [],
    modWork: {},
    cyberdocMods: [],
  };
  // A full tank for whatever the rig was built on.
  world.rig.fuel = rigTank(ctx, world);
  explore(world, ctx);
  addLog(
    world,
    `Day 1. The crew rolls out of ${viewOf(ctx.content, start.map).site(start)?.name ?? 'the city'} in the rig.`,
  );
  return world;
}
