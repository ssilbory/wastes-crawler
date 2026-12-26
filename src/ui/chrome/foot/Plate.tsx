import type { ComponentChildren } from 'preact';
import { fitName, nameParts } from '../../../render/chip-name.ts';
import type { FootScene, Standing } from '../../../render/foot/foot-scene.ts';
import type { FootFighter } from '../../../render/foot/foot-view.ts';
import { hpLevel } from '../../../render/hp-level.ts';
import type { Mark } from './FootScene.tsx';
import { textWidth } from './text-width.ts';

/** A name's size on each plate, and the room around it, in pixels (foot-scene.css). */
const NAME = { full: 14, mid: 13, small: 11.4 };
const AROUND = { full: 13, mid: 11, small: 7 };
const BADGE = { full: 36, mid: 34, small: 0 };

/** The shield in a corner of a plate, with what cover takes off a shot's roll (2.4.6). */
export const CoverBadge = () => (
  <span class="foot-shield" title="In cover">
    <svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="currentColor" d="M1 1h10v5h-1v2H9v1H8v1H7v1H5v-1H4V9H3V8H2V6H1z" />
    </svg>
    −2
  </span>
);

/** Someone in the fight: their plate over their figure, all of it one press to pick them. */
export function Plate(props: {
  at: Standing;
  fighter: FootFighter;
  room: FootScene['plate'];
  mark: Mark;
  onPick: (() => void) | null;
  children?: ComponentChildren;
}) {
  const { at, fighter: f, mark, onPick } = props;
  const { plate, cell } = at;
  const text = plate.h / { full: 42, mid: 38, small: 34 }[props.room];
  const width = plate.w - AROUND[props.room] - (f.cover ? BADGE[props.room] * text : 0);
  const { stem, no } = nameParts(
    fitName(f.short, (name) => textWidth(name, NAME[props.room] * text) <= width),
  );
  const inner = (
    <>
      <span class="foot-plate" style={{ height: plate.h }} data-box>
        <span class="foot-plate-line">
          <span class="foot-name">
            <span>{stem}</span>
            {no && <span> {no}</span>}
          </span>
          {f.cover && <CoverBadge />}
        </span>
        <span class="foot-plate-line">
          {f.fate ? (
            <span class="foot-fate">{f.fate}</span>
          ) : (
            <>
              <span class={`hp-bar ${hpLevel(f.health * 100)}`} aria-hidden="true">
                <span style={{ width: `${Math.round(f.health * 100)}%` }} />
              </span>
              <span class="foot-hp">
                {f.hp}/{f.maxHp}
              </span>
            </>
          )}
        </span>
      </span>
      {f.defending && <span class="foot-guard" title="Total defense" aria-hidden="true" />}
      {props.children}
    </>
  );
  const shape = { left: cell.x, top: cell.y, width: cell.w, height: cell.h };
  const cls = `foot-fighter foot-${f.side}${mark ? ` foot-${mark}` : ''}${f.fate ? ' foot-out' : ''}`;
  if (!onPick)
    return (
      <div class={cls} style={shape} title={f.detail} role="img" aria-label={f.detail}>
        {inner}
      </div>
    );
  return (
    <button
      type="button"
      class={cls}
      style={shape}
      title={f.detail}
      aria-label={f.detail}
      aria-pressed={mark !== null}
      onClick={onPick}
    >
      {inner}
    </button>
  );
}
