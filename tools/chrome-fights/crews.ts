// The starter crews pnpm chrome:fights sends out: whole or in part, and with hit points rolled over
// again, since one crew's rolls can decide who the foes drop first.
import type { Operator, WastesMap, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { gainXp } from '../../src/game/cwn/advance.ts';
import { recruitStarterCrew } from '../../src/game/cwn/starter-crew.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../../src/rules/cwn/advancement.ts';
import { createRng } from '../../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

export interface CrewKind {
  magic: boolean;
  setting: 'wastes' | 'magic';
  level: number;
}
export interface CrewPlan {
  /** How many of the starters come, or all of them; every crew of that size takes its turn. */
  size: number | null;
  /** Crews to roll hit points for, which take turns too. */
  rolls: number;
}

/** The crew's level on a map of each depth. */
export const LEVELS = [1, 3, 5] as const;

/** The crew that comes to a map: a magic one in the magical world. */
export function crewFor(map: WastesMap, magic: boolean): CrewKind {
  const level = LEVELS[map.depth];
  if (level === undefined) throw new Error(`no level for ${map.name}`);
  return { magic, setting: ctx.content.magicMaps.includes(map.id) ? 'magic' : 'wastes', level };
}

/** The maps a crew goes to: the wastes, and the magical world for those with magic. */
export const mapsFor = (magic: boolean): WastesMap[] =>
  ctx.content.maps.filter((m) => magic || !ctx.content.magicMaps.includes(m.id));

function choose<T>(xs: readonly T[], n: number): T[][] {
  if (n === 0) return [[]];
  return xs.flatMap((x, i) => choose(xs.slice(i + 1), n - 1).map((rest) => [x, ...rest]));
}

const known = new Map<string, WastesWorld[]>();

/** New games for the starters at a level, their skill points and new picks unspent. */
function games({ magic, setting, level }: CrewKind, size: number | null, roll: number) {
  const seed = `chrome-fights-${magic}-${setting}-${level}${roll === 0 ? '' : `-${roll}`}`;
  const key = `${seed} ${size}`;
  const before = known.get(key);
  if (before) return before;
  const rng = createRng(seed);
  const { roster } = recruitStarterCrew(ctx.data, ctx.rules, starterCrew, [], magic);
  const all = roster.map((o) => gainXp(ctx.data, ctx.rules, o, FAST_XP[level - 1] ?? 0, rng));
  const crews: Operator[][] = size === null || size >= all.length ? [all] : choose(all, size);
  const made = crews.map((crew) => newWastesWorld(ctx, crew, rng, magic, setting));
  known.set(key, made);
  return made;
}

/** A fresh game for the i-th fight. */
export function gameFor(kind: CrewKind, { size, rolls }: CrewPlan, i: number): WastesWorld {
  const made = games(kind, size, i % rolls);
  return structuredClone(made[(Math.floor(i / rolls) + (i % rolls)) % made.length] as WastesWorld);
}
