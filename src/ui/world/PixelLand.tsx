import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DayTint } from '../../render/hex-art.ts';
import type { HexCell } from '../../render/hex-view.ts';
import { UNIT } from '../../render/pixel/hexgrid.ts';
import { fogFrame, landFrame } from '../../render/pixel/overland.ts';
import { marksFrame, overlandLight, overlandRGBA } from '../../render/pixel/overland-marks.ts';
import type { Frame } from '../../render/pixel/frame.ts';
import { imageURL, rasterize } from './pixel-raster.ts';

/** A lit layer as an image the SVG can scale with the map's zoom. */
export const toURL = (f: Frame, light: ReturnType<typeof overlandLight>, lamps?: number): string =>
  imageURL(overlandRGBA(f, light, lamps), f.width, f.height);

/** What the icon layer draws from: each place's icons, which step aside for the party. */
const marksSignature = (cells: readonly HexCell[]) =>
  cells
    .filter((c) => c.site || c.dungeon || c.grove || c.lair || c.camp || c.exit || c.wreck)
    .map((c) =>
      [
        c.key,
        c.site,
        c.dungeon,
        c.grove,
        c.lair,
        c.camp,
        c.exit,
        c.wreck,
        c.party && c.form,
        c.leaving,
        c.quest,
        c.rumor,
      ].join(':'),
    )
    .join('|');

/**
 * The overland's land and icons as pixel art (docs/presentation-plan.md, V8), two images scaled
 * up whole pixels inside the map's SVG, under its clickable hexes. The land is drawn again only
 * when the land changes. The icons are drawn again when a place changes, or when the party arrives at
 * or leaves one, since its icon steps aside. Either is relit when the hour changes.
 */
export function PixelLand(props: {
  cells: HexCell[];
  size: number;
  width: number;
  height: number;
  /** From `landSignature` (src/render/hex-view.ts). */
  signature: string;
  tint?: DayTint | undefined;
  showMarks?: boolean;
  /** How brightly the towns' windows shine, 0 to 1. */
  windows?: number | undefined;
  /** Light and weather over the land; the fog of the unknown is laid again on top. */
  sky?: ComponentChildren;
  /** Drawn over the land and under the icons. */
  trail?: ComponentChildren;
  /** The party's own marker, over the icons. */
  children?: ComponentChildren;
}) {
  const { cells, size, width, height, tint, windows = 0 } = props;
  const lit = windows > 0;
  const marks = marksSignature(cells);
  const land = useMemo(
    () => landFrame(cells, size, width, height, rasterize),
    [props.signature, size, width, height],
  );
  const icons = useMemo(
    () => marksFrame(cells, size, width, height, lit),
    [marks, size, width, height, lit],
  );
  const light = overlandLight(tint);
  const lightKey = `${light.tint}:${light.bright}`;
  const landURL = useMemo(() => toURL(land, light), [land, lightKey]);
  const iconsURL = useMemo(() => toURL(icons, light, windows), [icons, lightKey, windows]);
  const veiled = Boolean(props.sky);
  const fogURL = useMemo(() => veiled && toURL(fogFrame(land), light), [land, lightKey, veiled]);
  const box = { width: land.width * UNIT, height: land.height * UNIT };
  return (
    <>
      <image class="pixel-land" href={landURL} {...box} preserveAspectRatio="none" />
      {props.sky}
      {fogURL && <image class="pixel-fog" href={fogURL} {...box} preserveAspectRatio="none" />}
      {props.trail}
      {props.showMarks !== false && (
        <>
          <image class="pixel-marks" href={iconsURL} {...box} preserveAspectRatio="none" />
          {props.children}
        </>
      )}
    </>
  );
}
