// Starting a Chrome Wastes game: the crew, the rig, and the City Edge (Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: The rig, Money).
import type {
  CrawlContent,
  JobsContent,
  LadderContent,
  NetworkContent,
  CwnData,
  Operator,
  VehicleSize,
  WastesContent,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { WASTES_SCHEMA_VERSION } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import { rngFromState, type Rng } from '../../../rules/rng.ts';
import { BULLETS } from '../combat/setup.ts';
import type { ChromeRules } from '../evaluate.ts';
import { vehicleStats, type VehicleStats } from '../vehicles.ts';
import { accessOf } from '../hacking.ts';
import { effortMaxOf, isMage } from '../magic.ts';
import { isSummoner, summonEffortMaxOf } from '../summoning.ts';
import { operatorSheet } from '../sheet.ts';
import { around, viewOf } from './map.ts';
import { rigCrew } from './party.ts';
import { checkRig, chipIn } from './rig-design.ts';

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

/**
 * Where the rig's factory mods sit in its mods: each at the first place its id isn't taken. A
 * factory id the mods no longer hold has no place.
 */
export function factorySlots(w: WastesWorld): Set<number> {
  const slots = new Set<number>();
  for (const id of w.rig.factory) {
    const at = w.rig.mods.findIndex((m, i) => m === id && !slots.has(i));
    if (at >= 0) slots.add(at);
  }
  return slots;
}

/** Ace Driver 2's free mod on the rig, with or without its driver aboard (1.6.1). */
const aceMod = (w: WastesWorld): string[] => (w.rig.ace ? [w.rig.ace.mod] : []);

/** Every mod on the rig, working or not, the free one last. */
export const fittedMods = (w: WastesWorld): string[] => [...w.rig.mods, ...aceMod(w)];

/**
 * The rig's mods that work (vendor/cwn-srd/ 2.8.3): factory mods, the rest unless their id is
 * backlogged, and Ace Driver 2's free one while its driver is in the crew. The backlog names
 * built mods only, so a factory copy of a backlogged id still works. With the crew split, the
 * driver must be with the rig.
 */
export function workingMods(w: WastesWorld): string[] {
  const factory = factorySlots(w);
  const built = w.rig.mods.filter((m, i) => factory.has(i) || !(m in w.rig.backlog));
  return rigCrew(w).some((o) => o.id === w.rig.ace?.driver) ? [...built, ...aceMod(w)] : built;
}

export type RigDesign = { model: string; fittings: string[]; weapons: string[] };

/** The rig as the crew built it, or the stock rig (Sam's call, 9c). */
export function rigDesign(ctx: WastesContext, w?: WastesWorld): RigDesign {
  const stock = ctx.rules.vehicles.rig;
  return w?.rig.design ?? { model: stock.model, fittings: stock.fittings, weapons: stock.weapons };
}

/** The rig's numbers: as built, or with a game's working mods, or with the `mods` given. */
export const rigStats = (
  ctx: WastesContext,
  w?: WastesWorld,
  mods: string[] = w ? workingMods(w) : [],
): VehicleStats => vehicleStats(ctx.data, ctx.rules.vehicles, { ...rigDesign(ctx, w), mods });

/** Fuel units a day of driving burns: a tank for a vehicle the rig's size (Sam's call, Fuel). */
export function rigDaily(ctx: WastesContext, w?: WastesWorld): number {
  // Every chassis a rig can be built on is a ground vehicle with a size.
  return ctx.content.fuel.tankUnits[rigStats(ctx, w).size as VehicleSize];
}

/** The rig's tank: a day of driving, or three with Supplementary Tanks (3.9.4). */
export function rigTank(ctx: WastesContext, w?: WastesWorld, mods?: string[]): number {
  return rigDaily(ctx, w) * rigStats(ctx, w, mods).tankDays;
}

/** The tank as built, every fitted mod counted: one out of upkeep still holds what it held. */
export const fittedTank = (ctx: WastesContext, w: WastesWorld): number =>
  rigTank(ctx, w, fittedMods(w));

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

/** Whether a design is the stock rig as it stands, which is saved as no design at all. */
export function isStockDesign(ctx: WastesContext, design: RigDesign): boolean {
  const stock = ctx.rules.vehicles.rig;
  return (
    design.model === stock.model &&
    design.fittings.join() === stock.fittings.join() &&
    design.weapons.join() === stock.weapons.join()
  );
}

/** The crew can't be more than the rig carries: the stock rig counts its factory mods (2.8.4). */
export function crewLimit(ctx: WastesContext, design: RigDesign | null = null): number {
  return design
    ? vehicleStats(ctx.data, ctx.rules.vehicles, design).crew
    : rigStats(ctx, undefined, ctx.rules.vehicles.rig.mods).crew;
}

/** An operator's own bullets, taken out of their inventory for the rig's pool (Sam's call, Ammo). */
export function poolBullets(o: Operator): { operator: Operator; bullets: number } {
  const isBullets = (i: Operator['inventory'][number]) => i.kind === 'gear' && i.id === BULLETS;
  return {
    operator: { ...o, inventory: o.inventory.filter((i) => !isBullets(i)) },
    bullets: o.inventory.filter(isBullets).reduce((s, i) => s + i.quantity, 0),
  };
}

type CrewTracks = Pick<WastesWorld, 'access' | 'effort' | 'summonEffort' | 'cyberCare'>;

/** What the world tracks for operators new to the crew on this day: Access, Effort, cyber upkeep. */
export function crewTracks(ctx: WastesContext, crew: readonly Operator[], day: number): CrewTracks {
  const care = ctx.content.cyberCare;
  return {
    access: Object.fromEntries(crew.map((o) => [o.id, accessOf(ctx.data, ctx.rules, o)])),
    effort: Object.fromEntries(
      crew
        .filter(isMage)
        .map((o) => [
          o.id,
          effortMaxOf(ctx.data, o, operatorSheet(ctx.data, ctx.rules, o).modifiers, ctx.rules.mods),
        ]),
    ),
    summonEffort: Object.fromEntries(
      crew
        .filter(isSummoner)
        .map((o) => [
          o.id,
          summonEffortMaxOf(
            ctx.data,
            o,
            operatorSheet(ctx.data, ctx.rules, o).modifiers,
            ctx.rules.mods,
          ),
        ]),
    ),
    // 1.5.2: Wired's starting cyber is maintained for two months; other cyber for one.
    cyberCare: Object.fromEntries(
      crew.flatMap((o) =>
        o.cyber.map((c) => [
          `${o.id}:${c.id}`,
          {
            due: day + (o.edges.includes('wired') ? care.wiredFirstDays : care.intervalDays),
            malfunction: null,
          },
        ]),
      ),
    ),
  };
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
  const limit = crewLimit(ctx, design);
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
      vehicles: [],
    },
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
