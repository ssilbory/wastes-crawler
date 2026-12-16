// What the dungeon minimap draws: everything the full map marks (Sam's call, 2026-12-15) but its
// furniture and plain floor.
import type { Automap, AutomapCell } from './automap-view.ts';

const FEATURE_CELLS = new Set<AutomapCell['kind']>(['out', 'up', 'down', 'trap']);

/** The automap as the minimap draws it. */
export const minimapFeatures = (map: Automap): Automap => ({
  ...map,
  cells: map.cells.filter((c) => FEATURE_CELLS.has(c.kind)),
  furniture: [],
});
