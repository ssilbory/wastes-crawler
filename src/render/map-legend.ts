// The legend under a full level map (docs/presentation-plan.md, V4): a scale bar of alternating
// square-long blocks, up to five, labelled in the game's unit, and a compass rose at the right. The
// maps are always drawn north up. Read-only.

/** Height of the strip under the map that holds its scale and compass. */
export const LEGEND_HEIGHT = 22;

export interface MapLegend {
  blocks: { x: number; width: number; dark: boolean }[];
  /** Where the bar sits, and its label. */
  y: number;
  label: string;
  compass: { x: number; y: number };
}

/** The legend for a map `size` pixels a square, each square `unit.per` of `unit.name` across. */
export function mapLegend(
  map: { width: number; height: number },
  size: number,
  unit: { per: number; name: string },
): MapLegend {
  const squares = Math.max(1, Math.min(5, Math.floor(map.width / size) - 3));
  return {
    blocks: Array.from({ length: squares }, (_, i) => ({
      x: i * size,
      width: size,
      dark: i % 2 === 0,
    })),
    y: map.height + 12,
    label: `${squares * unit.per} ${unit.name}`,
    compass: { x: map.width - 8, y: map.height + LEGEND_HEIGHT / 2 + 1 },
  };
}
