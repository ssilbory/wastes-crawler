import type { VNode } from 'preact';
import { useId, useMemo } from 'preact/hooks';
import { scaleBar, type DayTint, type ScaleBar } from '../../render/hex-art.ts';
import { landSignature, partyArt, townsAsShown, type HexCell } from '../../render/hex-view.ts';
import type { OverlandSky as Sky } from '../../render/overland-sky.ts';
import { FogLayer, LandLayer } from './HexLand.tsx';
import { HexArtDefs } from './HexArt.tsx';
import { HexMarks } from './HexMarks.tsx';
import { useMapKeys } from './map-keys.ts';
import { useMapTip } from './MapTip.tsx';
import { OverlandSky } from './OverlandSky.tsx';
import { PartySprite } from './PartySprite.tsx';
import { PixelLand } from './PixelLand.tsx';
import { ArrivalPulse, Traveler, TravelTrail } from './TravelMotion.tsx';
import type { Trip } from './trip.ts';
import { useSettings } from '../settings-store.ts';
import { cursorText } from '../../render/map-cursor.ts';
import { mapDisplay, type MapDisplay } from '../../render/map-zoom.ts';
import { markerSpot } from '../../render/travel-motion.ts';

const SIZE = 18;

export const HEX_SIZE = SIZE;

/** The scale bar in the map's corner: alternating hex-long blocks and the distance they cover. */
function ScaleBarMark(props: { bar: ScaleBar }) {
  const { bar } = props;
  const end = bar.blocks.at(-1) as ScaleBar['blocks'][number];
  return (
    <g class="scale-bar">
      <rect
        class="backing"
        x={bar.x - 4}
        y={bar.y - 13}
        width={end.x + end.width - bar.x + 8}
        height={bar.height + 17}
      />
      {bar.blocks.map((b) => (
        <rect
          key={b.x}
          class={b.dark ? 'dark' : 'light'}
          x={b.x}
          y={bar.y}
          width={b.width}
          height={bar.height}
        />
      ))}
      <text x={bar.x} y={bar.y - 3}>
        0
      </text>
      <text x={end.x + end.width} y={bar.y - 3} text-anchor="end">
        {bar.label}
      </text>
    </g>
  );
}

/**
 * The overland map as an inked chart on parchment (docs/presentation-plan.md, V2), drawn in
 * layers: terrain and its glyphs, shores, rivers, roads and bridges, the light of the hour, the fog of the unknown
 * with soft edges about what the party knows, a scale bar and a compass rose, then one
 * group per hex with its icons, which takes the clicks; clicking a hex, even under fog, picks it as
 * the destination. With `onDrag`, moving over hexes with the button held picks them too, for
 * painting in the map editor. Each hex is a button for the keyboard and screen readers
 * (`useMapKeys`): Tab to the map, the arrow keys, then Enter. Hovering a hex, a long press on it
 * on a phone, or moving the keyboard onto it shows a tooltip naming its site or terrain
 * (`useMapTip`).
 */
export function HexMap(props: {
  /** Campaign art sits on either side of the shared, interactive hex outlines. */
  chart?: { land: VNode; markers: VNode };
  cells: HexCell[];
  width: number;
  height: number;
  onPick: (col: number, row: number) => void;
  onDrag?: (col: number, row: number) => void;
  label?: string;
  display?: MapDisplay;
  /** The light of the quarter of the day, over the land but under the icons. */
  tint?: DayTint;
  /** Towns' lit windows and the weather, over known land. */
  sky?: Sky;
  /** The journey to play back, and what to call once it is over. */
  travel?: { trip: Trip; onEnd: () => void } | null;
}) {
  const { onDrag, tint, chart, travel, sky } = props;
  const trip = travel && travel.trip.path.length > 1 ? travel.trip : null;
  const display = props.display ?? mapDisplay(props);
  const cells = useMemo(
    () => townsAsShown(props.cells, display.westUp, trip),
    [props.cells, display.westUp, trip],
  );
  const layer = {
    cells,
    size: SIZE,
    width: props.width,
    height: props.height,
    signature: chart ? '' : landSignature(cells),
  };
  const windows = sky?.windows ?? 0;
  const keys = useMapKeys(cells, props.onPick, display.westUp);
  const tip = useMapTip();
  const hint = useId();
  // Pixel art draws the land, fog, hour, and icons as images (PixelLand.tsx); the hexes over them
  // are the same either way.
  const pixel = useSettings().graphics === 'pixel';
  // West-up, pixel maps leave the upright marks to the vector icons.
  const sprites = pixel && !display.westUp;
  const motion = travel && {
    ...travel,
    cells,
    size: SIZE,
    westUp: display.westUp,
    pixel: sprites,
  };
  const moving = motion && motion.trip.path.length > 1;
  const trail = moving ? <TravelTrail {...motion} /> : motion && <ArrivalPulse {...motion} />;
  const traveler = moving && <Traveler {...motion} tint={tint} />;
  const party = cells.find((c) => c.party);
  const air = sky && (windows > 0 || sky.weather) && (
    <OverlandSky {...layer} westUp={display.westUp} sky={sky} tint={tint} pixel={pixel} />
  );
  return (
    <>
      <svg
        ref={keys.svg}
        class={pixel ? 'hex-map pixel' : 'hex-map'}
        viewBox={`0 0 ${display.width} ${display.height}`}
        role="group"
        aria-label={props.label ?? 'Overland map'}
        data-west-up={display.westUp || undefined}
        aria-describedby={hint}
        onKeyDown={keys.onKeyDown}
      >
        {!chart && <HexArtDefs />}
        <g transform={display.transform}>
          {chart?.land ??
            (pixel ? (
              <PixelLand
                {...layer}
                tint={tint}
                showMarks={sprites}
                windows={windows}
                sky={air}
                trail={trail}
              >
                {traveler ||
                  (party && (
                    <PartySprite
                      art={partyArt(party.form)}
                      at={markerSpot(party, SIZE, false)}
                      tint={tint}
                    />
                  ))}
              </PixelLand>
            ) : (
              <>
                <rect
                  class="paper"
                  width={props.width}
                  height={props.height}
                  fill="url(#hm-paper)"
                />
                <LandLayer {...layer} />
                <rect
                  class="grain"
                  width={props.width}
                  height={props.height}
                  fill="url(#hm-grain)"
                />
                {tint && tint.opacity > 0 && (
                  <rect
                    class="day-tint"
                    width={props.width}
                    height={props.height}
                    fill={tint.color}
                    fill-opacity={tint.opacity}
                  />
                )}
                {air}
                <FogLayer {...layer} />
                {trail}
              </>
            ))}
          {!chart && !pixel && (
            <use
              class="compass"
              href="#hi-compass"
              x={props.width - SIZE * 3.2}
              y={SIZE * 0.6}
              width={SIZE * 2.6}
              height={SIZE * 2.6}
            />
          )}
          {cells.map((c) => (
            <g
              key={c.key}
              class={[
                'hex',
                c.terrain ? `t-${c.terrain}` : 'fog',
                c.visited ? 'visited' : '',
                c.route ? 'route' : '',
                c.destination ? 'destination' : '',
                c.quest ? 'quest' : '',
                c.work ? 'work' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-hex={c.key}
              role="button"
              aria-label={cursorText(c, !chart)}
              tabindex={c.key === keys.tabStop ? 0 : -1}
              {...tip.hexProps(c)}
              onFocus={(e: FocusEvent) => {
                keys.onFocus(c);
                tip.hexProps(c).onFocus(e);
              }}
              onClick={tip.onClick(() => props.onPick(c.col, c.row))}
              onPointerEnter={(e: PointerEvent) => {
                tip.hexProps(c).onPointerEnter(e);
                if (onDrag && e.buttons === 1) onDrag(c.col, c.row);
              }}
            >
              <polygon class="hit" points={c.points} />
              {!chart && (
                <HexMarks
                  cell={c}
                  size={SIZE}
                  westUp={display.westUp}
                  away={Boolean(moving)}
                  part={moving && !sprites ? 'icons' : undefined}
                  windows={sprites ? 0 : windows}
                />
              )}
            </g>
          ))}
          {moving && !sprites && (
            <>
              {traveler}
              {cells.map((c) => (
                <HexMarks key={c.key} cell={c} size={SIZE} westUp={display.westUp} part="labels" />
              ))}
            </>
          )}
          {chart?.markers}
        </g>
        <ScaleBarMark bar={scaleBar(display.height, SIZE * display.horizontalScale)} />
        {display.westUp && (
          <g class="map-bearings" aria-hidden="true">
            <text x={display.width / 2} y={SIZE}>
              W
            </text>
            <text x={display.width / 2} y={display.height - SIZE / 2}>
              E
            </text>
          </g>
        )}
      </svg>
      <p id={hint} class="sr-only">
        {display.westUp && 'West is up. '}Arrow keys move across the map. Enter picks the hex.
      </p>
      {tip.element}
    </>
  );
}
