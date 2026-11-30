// Starting a Chrome Wastes game: the crew, the rig, and the City Edge (Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: The rig, Money).
import type {
  CrawlContent,
  LadderContent,
  NetworkContent,
  CwnData,
  Operator,
  VehicleSize,
  WastesContent,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { BULLETS } from '../combat/setup.ts';
import type { ChromeRules } from '../evaluate.ts';
import { vehicleStats, type VehicleStats } from '../vehicles.ts';
import { accessOf } from '../hacking.ts';
import { effortMaxOf, isMage } from '../magic.ts';
import { isSummoner, summonEffortMaxOf } from '../summoning.ts';
import { operatorSheet } from '../sheet.ts';
import { around, viewOf } from './map.ts';
import { checkRig, chipIn } from './rig-design.ts';

/** Everything the wastes read. */
export interface WastesContext {
  data: CwnData;
  rules: ChromeRules;
  content: WastesContent;
  crawl: CrawlContent;
  ladder: LadderContent;
  networks: NetworkContent;
}

/** The rig's mods that work: those kept up (vendor/cwn-srd/ 2.8.3). */
export const workingMods = (w: WastesWorld): string[] =>
  w.rig.mods.filter((m) => !(m in w.rig.backlog));

export type RigDesign = { model: string; fittings: string[]; weapons: string[] };

/** The rig as the crew built it, or the stock rig (Sam's call, 9c). */
export function rigDesign(ctx: WastesContext, w?: WastesWorld): RigDesign {
  const stock = ctx.rules.vehicles.rig;
  return w?.rig.design ?? { model: stock.model, fittings: stock.fittings, weapons: stock.weapons };
}

/** The rig's numbers: as built, or with a game's working mods. */
export const rigStats = (ctx: WastesContext, w?: WastesWorld): VehicleStats =>
  vehicleStats(ctx.data, ctx.rules.vehicles, {
    ...rigDesign(ctx, w),
    mods: w ? workingMods(w) : [],
  });

/** Fuel units a day of driving burns: a tank for a vehicle the rig's size (Sam's call, Fuel). */
export function rigDaily(ctx: WastesContext, w?: WastesWorld): number {
  // Every chassis a rig can be built on is a ground vehicle with a size.
  return ctx.content.fuel.tankUnits[rigStats(ctx, w).size as VehicleSize];
}

/** The rig's tank: a day of driving, or three with Supplementary Tanks (3.9.4). */
export function rigTank(ctx: WastesContext, w?: WastesWorld): number {
  return rigDaily(ctx, w) * rigStats(ctx, w).tankDays;
}

/** How far the crew sees from the rig, in hexes (Sam's call, Sight). */
export const SIGHT = 2;

/** Marks the hexes around the rig seen. */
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

/** The crew can't be more than the rig carries. */
export function crewLimit(ctx: WastesContext, design: RigDesign | null = null): number {
  return design ? vehicleStats(ctx.data, ctx.rules.vehicles, design).crew : rigStats(ctx).crew;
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
): WastesWorld {
  if (operators.length === 0) throw new Error('a crew needs at least one operator');
  const magical = operators.find((o) => o.magic);
  if (magical && !magic) throw new Error(`${magical.name} needs a game with magic on`);
  const limit = crewLimit(ctx, design);
  if (operators.length > limit) throw new Error(`the rig carries ${limit}`);
  const built = design ? checkRig(ctx, design, operators) : null;
  if (built?.problem) throw new Error(built.problem);
  let bullets = 0;
  // Past the budget, the operators pay for the rig from their own cash.
  const paid = built ? chipIn(operators, built.chipIn) : operators;
  const crew = paid.map((o) => {
    bullets += o.inventory
      .filter((i) => i.kind === 'gear' && i.id === BULLETS)
      .reduce((s, i) => s + i.quantity, 0);
    return { ...o, inventory: o.inventory.filter((i) => !(i.kind === 'gear' && i.id === BULLETS)) };
  });
  const stockSeed = rng.int(0, 2 ** 31 - 1);
  const start =
    setting === 'magic' ? (ctx.content.magicStart ?? ctx.content.start) : ctx.content.start;
  const world: WastesWorld = {
    kind: 'chrome-wastes-world',
    version: 1,
    magic,
    rng: rng.state() as [number, number, number, number],
    map: start.map,
    position: { col: start.col, row: start.row },
    day: 1,
    steps: 0,
    crew,
    rig: {
      hp: built?.stats.hp ?? rigStats(ctx).hp,
      fuel: 0,
      spare: ctx.content.fuel.spareUnits,
      design,
      mods: [],
      backlog: {},
    },
    stash: {
      bullets,
      scrap: 0,
      components: 0,
      supplies: 0,
      remoteLinks: 0,
      paydata: [],
      implants: [],
      magic: [],
      grimoires: [],
    },
    stockSeed,
    crawl: null,
    infected: [],
    net: null,
    ladder: { beaten: [], ended: false },
    access: Object.fromEntries(crew.map((o) => [o.id, accessOf(ctx.data, ctx.rules, o)])),
    effort: Object.fromEntries(
      crew
        .filter(isMage)
        .map((o) => [
          o.id,
          effortMaxOf(ctx.data, o, operatorSheet(ctx.data, ctx.rules, o).modifiers),
        ]),
    ),
    strain: {},
    spellUses: {},
    summonEffort: Object.fromEntries(
      crew
        .filter(isSummoner)
        .map((o) => [
          o.id,
          summonEffortMaxOf(ctx.data, o, operatorSheet(ctx.data, ctx.rules, o).modifiers),
        ]),
    ),
    spirits: [],
    sites: {},
    frail: [],
    // 1.7.5: a month of lifestyle comes prepaid.
    living: { paidThrough: ctx.content.living.monthDays, squatting: false },
    // 1.5.2: Wired's starting cyber is maintained for two months; other cyber for one.
    cyberCare: Object.fromEntries(
      crew.flatMap((o) =>
        o.cyber.map((c) => [
          `${o.id}:${c.id}`,
          {
            due:
              1 +
              (o.edges.includes('wired')
                ? ctx.content.cyberCare.wiredFirstDays
                : ctx.content.cyberCare.intervalDays),
            malfunction: null,
          },
        ]),
      ),
    ),
    explored: {},
    scouted: {},
    dronesFlown: [],
    encounter: null,
    log: [],
    over: false,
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
