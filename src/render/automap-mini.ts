// What the dungeon minimap beside the view draws besides its walls and doors (Sam's ask,
// 2026-12-13): the fixed features the party has found, as the full automap draws them. The stairs
// and way out, known armed traps, locked doors, unopened chests, and the vaults and hoards Query
// the Skull located show; groups and the boss, the floor, furniture, and sensed magic don't.
// Read-only.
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
