// Zombie infection's numbers (Sam's calls, docs/rules-adaptation.md, Chrome Wastes foes).

/** A shift is a quarter of the day: two of its eight steps. */
export const STEPS_PER_SHIFT = 2;
/** System Strain an infection lays on each shift. */
export const INFECTION_STRAIN = 2;

/** Shifts that end between two step counts of the same day. */
export const shiftsBetween = (from: number, to: number): number =>
  Math.floor(to / STEPS_PER_SHIFT) - Math.floor(from / STEPS_PER_SHIFT);
