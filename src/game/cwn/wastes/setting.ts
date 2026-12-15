// Which world a game is in, the wastes or the magical one (8f2), and the boss ladder it climbs. The
// map tells: a game with magic on can still be in the plain wastes.
import type { Ladder, LadderRung, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { WastesContext } from './world.ts';

/** This game's ladder, or null in a world with none. */
export const ladderOf = (
  ctx: Pick<WastesContext, 'content' | 'ladder'>,
  w: Pick<WastesWorld, 'map'>,
): Ladder | null => (ctx.content.magicMaps.includes(w.map) ? ctx.ladder.magic : ctx.ladder);

/** A rung of either world's ladder; rung ids are unique across both. */
export const findRung = (
  ctx: Pick<WastesContext, 'ladder'>,
  id: string | null,
): LadderRung | undefined =>
  [...ctx.ladder.rungs, ...(ctx.ladder.magic?.rungs ?? [])].find((r) => r.id === id);
