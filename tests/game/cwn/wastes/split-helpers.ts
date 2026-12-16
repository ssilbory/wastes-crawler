import type { WastesContent, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { leaveRig, type Leaving } from '../../../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

type Map = WastesContent['maps'][number];

/** The tiny test map with these odds of foes everywhere, all of them the same two thugs. */
const withOdds = (odds: number, patch: Partial<Map> = {}): WastesContext => {
  const map = nth(tiny.maps, 0);
  const encounterOdds = { road: odds, ordinary: odds, dangerous: odds };
  const encounters = [nth(map.encounters, 0)];
  return {
    ...tinyCtx,
    content: {
      ...tiny,
      maps: [{ ...map, encounterOdds, encounters, ...patch }, nth(tiny.maps, 1)],
    },
  };
};
/** Nothing ever comes. */
export const calm = withOdds(1e9);
/** Two thugs come to every hex, every night. */
export const rough = withOdds(1);
export { withOdds };

export const dice = (seed = 'split') => createRng(seed);

/** A crew on open ground two hexes from the gate, with 90 bullets and 10 fuel in the jerrycans. */
export function crewOut(ids: readonly string[] = ['a', 'b', 'c'], ctx = calm): WastesWorld {
  const w = newWastesWorld(
    ctx,
    ids.map((id) => operator(id, { foci: [] })),
    dice(),
  );
  w.position = { col: 3, row: 2 };
  w.stash.bullets = 90;
  w.rig.spare = 10;
  return w;
}

/** The same crew with these left at the rig. */
export function splitCrew(
  stay: readonly string[],
  leaving: Partial<Leaving> = {},
  w = crewOut(),
): WastesWorld {
  const why = leaveRig(calm, w, { stay, ...leaving });
  if (why) throw new Error(why);
  return w;
}

export const away = (w: WastesWorld): NonNullable<WastesWorld['away']> => {
  if (!w.away) throw new Error('the crew is together');
  return w.away;
};

/** Two thugs waiting for the party, or for those at the rig. */
export const thugs = (group?: 'rig'): NonNullable<WastesWorld['encounter']> => ({
  entry: 0,
  count: 2,
  hostile: true,
  scouted: false,
  caught: false,
  ...(group && { group }),
});

/** Fights the waiting encounter with the result given: the fallen end as `fallen` says. */
export function fightTo(
  ctx: WastesContext,
  w: WastesWorld,
  winner: 'party' | 'enemy',
  fallen: Record<string, 'dead' | 'down'> = {},
): Battle {
  const b = beginFight(ctx, w, dice());
  for (const c of b.combatants) {
    const fell = fallen[c.id];
    if (fell) Object.assign(c, { status: fell, hp: 0 });
    else if (c.side === 'enemy' && winner === 'party') Object.assign(c, { status: 'dead', hp: 0 });
  }
  b.winner = winner;
  endFight(ctx, w, b, dice('after'));
  return b;
}
