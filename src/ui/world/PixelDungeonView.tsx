import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { environment, type AmbientFrame } from '../../render/pixel/environment.ts';
import { seedOf } from '../../render/pixel/texel.ts';
import { VIEW_HEIGHT, VIEW_WIDTH, type Panel } from '../../render/dungeon-view.ts';
import { renderScene } from '../../render/pixel/scene.ts';
import { lampsOf } from '../../render/dungeon-lamps.ts';
import { flickers, lightFrame } from '../../render/pixel/shade.ts';
import type { DungeonViewProps } from './DungeonView.tsx';
import { EncounterFigures } from './EncounterFigures.tsx';
import { rasterize } from './pixel-raster.ts';

/**
 * What stands in the view, as invisible boxes over the canvas: each carries its name on hover and
 * its kind as a class, as the vector view's shapes do.
 */
function Marks(props: { panels: Panel[] }) {
  return (
    <svg class="marks" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} aria-hidden="true">
      {props.panels.map((p) => {
        if (p.furniture) {
          const a = p.furniture;
          return (
            <svg
              key={p.key}
              class={`furniture ${a.kind}`}
              x={a.x}
              y={a.y}
              width={a.size}
              height={a.size}
            >
              <title>{a.kind}</title>
              <rect width="100%" height="100%" />
            </svg>
          );
        }
        if (!p.occupant) return null;
        const o = p.occupant;
        return (
          <g key={p.key} class={`occupant ${o.kind}`}>
            <title>{o.title}</title>
            {o.pieces.map((piece, i) => (
              <svg
                key={i}
                class={piece.figure ? (piece.foe ? 'foe' : 'captive') : 'furniture'}
                x={piece.x}
                y={piece.y}
                width={piece.size}
                height={piece.size}
              >
                <rect width="100%" height="100%" />
              </svg>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function Atmosphere({ frames, tint }: { frames: AmbientFrame[]; tint: string }) {
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    layer.current?.querySelectorAll('canvas').forEach((canvas, i) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const paint = (path: string, color: string, opacity: number) => {
        if (!path) return;
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ctx.fill(new Path2D(path));
      };
      const f = frames[i] as AmbientFrame;
      paint(f.faint, tint, 0.27);
      paint(f.dust, '#fff4cd', 0.54);
      paint(f.wake, '#a0dbda', 0.22);
      paint(f.ripple, '#c3fff5', 0.45);
      paint(f.embers, '#ffb241', 0.93);
      paint(f.lamps, '#420c17', 0.67);
    });
  }, [frames, tint]);
  if (!frames.some((f) => f.dust || f.faint || f.ripple || f.wake || f.embers || f.lamps))
    return null;
  // Match the base canvas's pixel boundaries even when the viewport scale is fractional.
  return (
    <div class="atmosphere" ref={layer} aria-hidden="true">
      {frames.map((_, i) => (
        <canvas
          key={i}
          width={VIEW_WIDTH}
          height={VIEW_HEIGHT}
          style={{ animationDelay: `${(i - frames.length) * 125}ms` }}
        />
      ))}
    </div>
  );
}

/**
 * The first-person view as pixel art (docs/presentation-plan.md, V8): the panels laid into a 320
 * by 240 frame with procedural textures, lit and dithered to each material's ramp, and scaled up
 * whole pixels at a time. A torch's view is drawn three times, a little dimmer each, and CSS steps
 * between them; screenshots and reduced motion hold the brightest.
 */
export function PixelDungeonView(props: DungeonViewProps) {
  const { light } = props;
  const illustrated = props.foes?.some((f) => f.portrait);
  const scene = useRef<HTMLDivElement>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  // The screen draws the view afresh on every change to the game; the frame is only painted when
  // what it shows has changed.
  const levels = light ? flickers(light, props.flicker) : [];
  const key = JSON.stringify([props.panels, props.foes ?? [], light, levels]);
  const drawing = useMemo(() => {
    if (!light) return null;
    const frame = renderScene(props.panels, props.foes ?? [], rasterize);
    const lamps = lampsOf(props.panels);
    const seed = seedOf(props.panels.find((p) => p.key === 'floor-0-0')?.seed ?? '');
    return {
      images: levels.map(
        (level) => new ImageData(lightFrame(frame, light, level, lamps), VIEW_WIDTH, VIEW_HEIGHT),
      ),
      air: environment(frame, light, seed),
    };
  }, [key]);
  useLayoutEffect(() => {
    drawing?.images.forEach((image, i) => {
      canvases.current[i]?.getContext('2d')?.putImageData(image, 0, 0);
    });
  }, [drawing]);
  useLayoutEffect(() => {
    const g = scene.current;
    if (!g || !props.moves) return;
    g.style.animation = 'none';
    // Reading layout makes the browser drop the old animation before the next one starts.
    void g.getBoundingClientRect();
    g.style.animation = '';
  }, [props.moves]);
  return (
    <div
      class={[
        'dungeon-view',
        'pixel',
        light ? '' : 'dark',
        levels.length > 1 ? 'flicker' : '',
        props.motion ? `move-${props.motion}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="img"
      aria-label={props.label}
    >
      <div class="scene" ref={scene}>
        {levels.map((_, i) => (
          <canvas
            key={`${levels.length}-${i}`}
            class={`frame frame-${i}`}
            width={VIEW_WIDTH}
            height={VIEW_HEIGHT}
            ref={(c) => {
              canvases.current[i] = c;
            }}
          />
        ))}
        {light && drawing && <Atmosphere frames={drawing.air} tint={light.tint} />}
        {light && illustrated && props.foes && (
          <svg
            class="encounter-layer"
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            aria-hidden="true"
          >
            <EncounterFigures pixel foes={props.foes} panels={props.panels} light={light} />
          </svg>
        )}
        {light && <Marks panels={props.panels} />}
      </div>
      {!light && <span class="pitch-dark">Pitch dark</span>}
    </div>
  );
}
