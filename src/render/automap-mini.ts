// The found fixed features the dungeon minimap draws: stairs (seen or named by Query the Skull),
// traps, locks, chests, vaults, hoards.
import type { Automap, AutomapCell } from './automap-view.ts';

const FEATURE_CELLS = new Set<AutomapCell['kind']>(['out', 'up', 'down', 'trap']);

export type MinimapFeatures = Pick<Automap, 'cells' | 'marks' | 'locks' | 'located'>;

/** The automap's found fixed features, for the minimap. */
export const minimapFeatures = (map: Automap): MinimapFeatures => ({
  cells: map.cells.filter((c) => FEATURE_CELLS.has(c.kind)),
  marks: map.marks,
  locks: map.locks,
  located: map.located.filter((m) => m.what !== 'boss'),
});
