import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { darkness, poolAt, type LightView } from '../../render/dungeon-light.ts';
import { lampGlows, type Glow } from '../../render/dungeon-lamps.ts';
import { VIEW_HEIGHT, VIEW_WIDTH, type Panel } from '../../render/dungeon-view.ts';
import type { Relief } from '../../render/dungeon-relief.ts';
import type { TrapArt } from '../../render/trap-art.ts';
import type { Motion } from '../../render/dungeon-motion.ts';
import type { PortraitFigure } from '../../render/encounter-portrait.ts';
import type { Flicker } from '../../data/schemas/index.ts';
import { FigureParts } from '../arena/Figure.tsx';
import { useSettings } from '../settings-store.ts';
import { FurnitureShape, OccupantShape } from './DungeonProps.tsx';
import { PixelDungeonView } from './PixelDungeonView.tsx';

const DARK = '#050404';

/** The dark over one panel: flat on a face square to the view, a gradient on one running away. */
function Shadow(props: { panel: Panel; light: LightView }) {
  const { panel, light } = props;
  const near = darkness(light, panel.span.near);
  const far = darkness(light, panel.span.far);
  if (near === 0 && far === 0) return null;
  if (near === far)
    return <polygon class="shadow" points={panel.points} fill={DARK} fill-opacity={near} />;
  const id = `dv-shadow-${panel.key}`;
  const [x1, y1] = panel.span.from;
  const [x2, y2] = panel.span.to;
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
        <stop offset="0" stop-color={DARK} stop-opacity={near} />
        <stop offset="1" stop-color={DARK} stop-opacity={far} />
      </linearGradient>
      <polygon class="shadow" points={panel.points} fill={`url(#${id})`} />
    </>
  );
}

/** A surface's relief (docs/presentation-plan.md, V7): light stones, grime, bevels, cracks, grain. */
function ReliefShapes(props: { relief: Relief }) {
  const { relief } = props;
  return (
    <>
      {relief.lights && <path class="lights" d={relief.lights} />}
      {relief.grime.map((d, i) => (
        <path key={i} class="grime" d={d} />
      ))}
      {relief.undersides && <path class="undersides" d={relief.undersides} />}
      {relief.bevels && <path class="bevels" d={relief.bevels} />}
      {relief.cracks && <path class="cracks" d={relief.cracks} />}
    </>
  );
}

/**
 * The light pooling over one panel near the party (docs/presentation-plan.md, V7), in its own
 * colour: flat on a face square to the view, a gradient on one running away.
 */
function Pool(props: { panel: Panel; light: LightView }) {
  const { panel, light } = props;
  const near = poolAt(light, panel.span.near);
  const far = poolAt(light, panel.span.far);
  if (near === 0 && far === 0) return null;
  if (near === far)
    return <polygon class="pool" points={panel.points} fill={light.tint} fill-opacity={near} />;
  const id = `dv-pool-${panel.key}`;
  const [x1, y1] = panel.span.from;
  const [x2, y2] = panel.span.to;
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
        <stop offset="0" stop-color={light.tint} stop-opacity={near} />
        <stop offset="1" stop-color={light.tint} stop-opacity={far} />
      </linearGradient>
      <polygon class="pool" points={panel.points} fill={`url(#${id})`} />
    </>
  );
}

/** The glow about a brazier or an altar's candles (src/render/dungeon-lamps.ts). */
function LampGlow(props: { glow: Glow }) {
  const g = props.glow;
  return (
    <ellipse
      class="lamp-glow"
      cx={g.cx}
      cy={g.cy}
      rx={g.rx}
      ry={g.ry}
      fill="url(#dv-lamp)"
      opacity={g.opacity}
    />
  );
}

/** A known trap's stain, holes, wire, wedge, and the party's chalk ring over all. */
function TrapMarks(props: { art: TrapArt }) {
  const { art } = props;
  return (
    <>
      {art.stain && <path class={`stain ${art.stainKind ?? ''}`} d={art.stain} />}
      {art.holes && <path class="holes" d={art.holes} />}
      {art.wire && <path class="wire" d={art.wire} />}
      {art.wedge && <path class="wedge" d={art.wedge} />}
      <path class="chalk" d={art.chalk} />
    </>
  );
}

export interface DungeonViewProps {
  panels: Panel[];
  light: LightView | null;
  label: string;
  /** How the view moves in after the party's last move (src/render/dungeon-motion.ts). */
  motion?: Motion | null;
  /** Counts the moves, so the same motion twice plays twice. */
  moves?: number;
  /** A pending encounter's foes, standing ahead (src/render/encounter-portrait.ts). */
  foes?: PortraitFigure[];
  /** How hard a torch flickers (the Torch flicker setting); the views read it from the settings. */
  flicker?: Flicker;
}

/** The first-person view, as pixel art or smooth shapes as the player's settings choose. */
export function DungeonView(props: DungeonViewProps) {
  const { graphics, flicker } = useSettings();
  return graphics === 'pixel' ? (
    <PixelDungeonView {...props} flicker={flicker} />
  ) : (
    <VectorDungeonView {...props} flicker={flicker} />
  );
}

/**
 * The first-person view in smooth shapes: the panels far to near with their stone and wood, then
 * the light over them, a falloff into the dark toward the vanishing point and the colour the light
 * casts (docs/presentation-plan.md, V1). With no light, the view is pitch dark.
 */
export function VectorDungeonView(props: DungeonViewProps) {
  const { light } = props;
  // Braziers and candles light their squares (Sam's ask), whatever the party carries.
  const glows = new Map(lampGlows(props.panels).map((g) => [g.key, g]));
  // Each move restarts the motion on the same scene: the view is patched, not rebuilt, so a step
  // changes a few attributes rather than recreating hundreds of nodes.
  const scene = useRef<SVGGElement>(null);
  // The scene is clipped to the frame inside its moving group, so a turn or a step that shrinks or
  // slides it shows the dark around it, never the cells drawn past the frame's edges (the ones
  // beside the party, behind its side walls).
  const frame = `dv-frame-${useId()}`;
  useLayoutEffect(() => {
    const g = scene.current;
    if (!g || !props.moves) return;
    g.style.animation = 'none';
    // Reading layout makes the browser drop the old animation before the next one starts.
    void g.getBoundingClientRect();
    g.style.animation = '';
  }, [props.moves]);
  return (
    <svg
      class={[
        'dungeon-view',
        light ? '' : 'dark',
        light?.flicker && props.flicker !== 'off'
          ? `flicker flicker-${props.flicker ?? 'normal'}`
          : '',
        props.motion ? `move-${props.motion}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      // The light's colour, for the rims it catches on what stands in the view (V7).
      style={light ? { '--light': light.tint } : undefined}
      role="img"
      aria-label={props.label}
    >
      {light && (
        <defs>
          <radialGradient id="dv-glow" cx="0.5" cy="1" r="0.9">
            <stop offset="0" stop-color={light.tint} stop-opacity={light.tintOpacity} />
            <stop offset="1" stop-color={light.tint} stop-opacity="0" />
          </radialGradient>
        </defs>
      )}
      <defs>
        <radialGradient id="dv-lamp">
          <stop offset="0" stop-color="#ffb347" stop-opacity="0.55" />
          <stop offset="0.45" stop-color="#ff8a2a" stop-opacity="0.22" />
          <stop offset="1" stop-color="#ff8a2a" stop-opacity="0" />
        </radialGradient>
      </defs>
      <clipPath id={frame}>
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} />
      </clipPath>
      <g class="scene" ref={scene}>
        <g clip-path={`url(#${frame})`}>
          <rect class="ceiling" width={VIEW_WIDTH} height={VIEW_HEIGHT / 2} />
          <rect class="floor" y={VIEW_HEIGHT / 2} width={VIEW_WIDTH} height={VIEW_HEIGHT / 2} />
          {props.panels.map((p) =>
            p.furniture ? (
              <g key={p.key}>
                {glows.get(`glow-${p.key}`) && (
                  <LampGlow glow={glows.get(`glow-${p.key}`) as Glow} />
                )}
                <FurnitureShape panel={p} light={light} />
              </g>
            ) : p.occupant ? (
              <OccupantShape key={p.key} panel={p} light={light} />
            ) : (
              <g
                key={p.key}
                class={`panel-${p.kind}`}
                // A trap fades into the floor it lies on, which carries its own shadow.
                opacity={p.trap && light ? 1 - darkness(light, p.span.near) : undefined}
              >
                {p.breach && (
                  <clipPath id={`dv-breach-${p.key}`}>
                    <path d={p.breach.clip} clip-rule="evenodd" />
                  </clipPath>
                )}
                <g clip-path={p.breach ? `url(#dv-breach-${p.key})` : undefined}>
                  {(!p.trap || p.trap.plate) && <polygon points={p.points} fill={p.fill} />}
                  {p.trap && <TrapMarks art={p.trap} />}
                  {p.detail.patches && <path class="patches" d={p.detail.patches} />}
                  {p.detail.relief && <ReliefShapes relief={p.detail.relief} />}
                  {p.accent && (
                    <path
                      fill={p.accentColor ?? (p.surface === 'tile' ? '#8b7344' : '#9ae5d1')}
                      d={p.accent}
                    />
                  )}
                  {p.detail.lines && <path class="detail" d={p.detail.lines} />}
                  {p.frame && p.leaf && (
                    <>
                      <polygon class="door-frame" points={p.frame} fill={p.leaf.fill} />
                      {p.leaf.detail.relief && <ReliefShapes relief={p.leaf.detail.relief} />}
                      <path class="detail" d={p.leaf.detail.lines} />
                      <path class="iron" d={p.leaf.detail.patches} />
                    </>
                  )}
                  {light && !p.trap && <Pool panel={p} light={light} />}
                  {light && !p.trap && <Shadow panel={p} light={light} />}
                </g>
                {p.breach && (
                  // The broken rim and the rubble at its foot, dimmed with the wall they came from.
                  <g opacity={light ? 1 - darkness(light, p.span.near) : undefined}>
                    <path class="rim" d={p.breach.rim} />
                    <path class="rubble" d={p.breach.rubble} />
                  </g>
                )}
              </g>
            ),
          )}
          {light &&
            props.foes?.map((f) => (
              <svg
                key={f.key}
                class="foe"
                x={f.x}
                y={f.y}
                width={f.size}
                height={f.size}
                viewBox="0 0 48 48"
                opacity={1 - darkness(light, f.depth)}
              >
                <FigureParts figure={f.figure} down={false} light={f.light} mirror={f.mirror} />
              </svg>
            ))}
        </g>
      </g>
      {light && <rect class="glow" width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#dv-glow)" />}
      {!light && (
        <text class="pitch-dark" x={VIEW_WIDTH / 2} y={VIEW_HEIGHT / 2}>
          Pitch dark
        </text>
      )}
    </svg>
  );
}
