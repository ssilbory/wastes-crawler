// Loads as text and as bars: a member's, on the Readied and Stowed headings, and an animal's. Pure.
import type { Load } from '../rules/encumbrance.ts';

const PAST = { overloaded: 'Overloaded', 'too-heavy': 'Too heavy to move' } as const;

/** "Overloaded by 2", or "Too heavy to move by 9"; null within the limits. */
export const overText = (load: Load, by = load.excess): string | null =>
  load.state === 'ok' ? null : `${PAST[load.state]} by ${by}`;

/** The load in a line: "Readied 3/5, Stowed 8/10", and Overloaded or too heavy past them. */
export function loadText(load: Load): string {
  const base = `Readied ${load.readied}/${load.readiedLimit}, Stowed ${load.stowed}/${load.stowedLimit}`;
  return load.state === 'ok' ? base : `${base}. ${overText(load)}`;
}

export interface LoadBar {
  /** "3 of 5, 2 free", or "7 of 5". */
  text: string;
  /** "Overloaded by 2", when this limit is one that is passed. */
  over: string | null;
  /** What part of it isn't in the lines below the heading. */
  note: string | null;
  /** The lines' own weight and the part the note tells of, as percentages of the bar. */
  own: number;
  other: number;
  /** Where the limit falls on a bar that runs past it, as a percentage. */
  limit: number | null;
}

function bar(
  used: number,
  limit: number,
  over: (by: number) => string | null,
  other = 0,
  note: ((n: number) => string) | null = null,
): LoadBar {
  const past = used - limit;
  const full = Math.max(used, limit, 1);
  return {
    text: past > 0 ? `${used} of ${limit}` : `${used} of ${limit}, ${-past} free`,
    over: past > 0 ? over(past) : null,
    note: other > 0 && note ? note(other) : null,
    own: ((used - other) / full) * 100,
    other: (other / full) * 100,
    limit: past > 0 ? (limit / full) * 100 : null,
  };
}

/** The Readied heading's bar. Worn armor and shields count toward it (Worn items). */
export const readiedBar = (load: Load, worn: number): LoadBar =>
  bar(
    load.readied,
    load.readiedLimit,
    (by) => overText(load, by),
    worn,
    (n) => `Includes ${n} worn`,
  );

/** The Stowed heading's bar, with the member's share of the party stash. */
export const stowedBar = (load: Load, stash: number): LoadBar =>
  bar(
    load.stowed,
    load.stowedLimit,
    (by) => overText(load, by),
    stash,
    (n) => `Includes ${n} of the party stash`,
  );

/** An animal's bar, against what it can carry now. A rider come back to life can put it past that. */
export const animalBar = (used: number, limit: number): LoadBar =>
  bar(used, limit, (by) => `Overloaded by ${by}`);
