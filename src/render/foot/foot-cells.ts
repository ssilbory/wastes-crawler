// Who and what shares one side's part of a range band in a Chrome fight on foot (foot-scene.ts):
// which people show when they don't all fit, and where each stands among the cover. Pure.
import type { CoverArt } from '../../data/schemas/cwn/index.ts';
import type { Side } from '../../game/cwn/combat/types.ts';
import type { Band } from '../../rules/cwn/bands.ts';

export interface Stander {
  id: string;
  side: Side;
  band: Band;
  /** Out of the fight: the first to go behind "+N more". */
  out: boolean;
  /** The acting operator and the target always show. */
  pinned: boolean;
  /** Hurt or missed in the last step, so among the first to show. */
  recent: boolean;
  /** One of the crew with a tag over their plate, as every foe with a plan has. */
  tagged?: boolean;
  /** Against the usual size, and how far down its 48-unit box its top is (foot-figure.ts). */
  size: number;
  top: number;
  /** The cover they're behind. */
  behind?: Cover | undefined;
}

/** A spot's piece of cover, and its place among the ground's. */
export interface Cover {
  spot: string;
  art: CoverArt;
  order: number;
}

/** Cover with room behind it for one more. */
export interface Free extends Cover {
  side: Side;
  band: Band;
  heavy: boolean;
}

/** Some of a list from a place in it, going round from its end to its start. */
const around = <T>(list: readonly T[], from: number, many: number): T[] => {
  const at = from % list.length;
  return [...list.slice(at), ...list.slice(0, at)].slice(0, many);
};

/**
 * Who shows of a band with room for `room`, the last place going to "+N more" if some don't. Each
 * press of it brings on the next ones, round to the first; whoever is picked stays, unless that
 * would leave no room for anyone else.
 */
export function showing(list: readonly Stander[], room: number, turned: number): Stander[] {
  if (list.length <= room) return [...list];
  const place = (s: Stander) => (s.recent ? 0 : s.out ? 2 : 1);
  const order = [...list].sort((a, b) => place(a) - place(b));
  const pinned = order.filter((s) => s.pinned);
  const others = order.filter((s) => !s.pinned);
  const seats = Math.max(1, room - 1);
  const free = seats - pinned.length;
  const shown =
    free > 0
      ? [...pinned, ...around(others, turned * free, free)]
      : around([...pinned, ...others], turned * seats, seats);
  return list.filter((s) => shown.includes(s));
}

/** Everyone and all the free cover of one side in one band, each piece where it always is. */
export type Cell = { at: Stander } | { free: Free } | { more: number };

export function cellsOf(shown: readonly Stander[], free: readonly Free[], hidden: number): Cell[] {
  const place = (c: { at: Stander } | { free: Free }) =>
    'free' in c ? c.free.order + 0.5 : (c.at.behind?.order ?? Infinity);
  const all = [...shown.map((at) => ({ at })), ...free.map((f) => ({ free: f }))];
  const last = all.filter((c) => place(c) === Infinity);
  const first = all.filter((c) => place(c) !== Infinity).sort((a, b) => place(a) - place(b));
  return [...first, ...last, ...(hidden > 0 ? [{ more: hidden }] : [])];
}
