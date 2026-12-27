// The starter crews pnpm chrome:fights sends out: whole or in part, and with hit points rolled over
// again, since one crew's rolls can decide who the foes drop first.
import type { Operator, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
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
