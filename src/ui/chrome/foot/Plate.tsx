import type { ComponentChildren } from 'preact';
import { fitName, nameParts } from '../../../render/chip-name.ts';
import type { FootScene, Standing } from '../../../render/foot/foot-scene.ts';
import type { FootFighter } from '../../../render/foot/foot-view.ts';
import { hpLevel } from '../../../render/hp-level.ts';
import { CoverBadge } from './CoverBadge.tsx';
import { PlanGlyph, PlanTag, TeamTag } from './PlanTag.tsx';
import type { Mark } from './FootScene.tsx';
import { textWidth } from './text-width.ts';

/** A name's size on each plate, and the room around it, in pixels (foot-scene.css). */
const NAME = { full: 14, mid: 13, small: 11.4 };
const AROUND = { full: 13, mid: 11, small: 7 };
const BADGE = { full: 36, mid: 34, small: 0 };
const RANK = { full: 13, mid: 13, small: 11 };

/** Someone in the fight: their plate over their figure, all of it one press to pick them. */
export function Plate(props: {
  at: Standing;
  fighter: FootFighter;
  room: FootScene['plate'];
  mark: Mark;
  onPick: (() => void) | null;
  /** The pointer or the keyboard comes to them, or leaves. */
  onPoint: (at: boolean) => void;
  children?: ComponentChildren;
}) {
  const { at, fighter: f, mark, onPick } = props;
  const { plate, cell } = at;
  const text = plate.h / { full: 42, mid: 38, small: 34 }[props.room];
  const taken = (f.cover ? BADGE[props.room] : 0) + (f.leads ? RANK[props.room] : 0);
  const width = plate.w - AROUND[props.room] - taken * text;
  const { stem, no } = nameParts(
    fitName(f.short, (name) => textWidth(name, NAME[props.room] * text) <= width),
  );
  const badge = f.cover && <CoverBadge of={f.cover} />;
  // Little plates have no room for it.
  const low = props.room === 'small';
  const inner = (
    <>
      {f.plan && at.plan && <PlanTag of={f.plan} at={at.plan} room={props.room} text={text} />}
      {at.plan && <TeamTag of={f.team} at={at.plan} room={props.room} text={text} />}
      {f.chips.length > 0 && (
        <span class="foot-chips" style={{ top: plate.h + 2 }} aria-hidden="true">
          {f.chips.map((c) => (
            <span key={c.icon} class={`foot-chip-${c.icon}`} title={c.words}>
              <PlanGlyph of={c.icon} />
              {c.count && <b>{c.count}</b>}
            </span>
          ))}
        </span>
      )}
      <span class="foot-plate" style={{ height: plate.h }} data-box>
        <span class="foot-plate-line">
          <span class="foot-name">
            {f.leads && <PlanGlyph of="leader" />}
            <span>{stem}</span>
            {no && <span> {no}</span>}
          </span>
          {!low && badge}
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
      {low && badge}
      {f.defending && <span class="foot-guard" title="Total defense" aria-hidden="true" />}
      {props.children}
    </>
  );
  const shape = { left: cell.x, top: cell.y, width: cell.w, height: cell.h };
  const cls = `foot-fighter foot-${f.side}${mark ? ` foot-${mark}` : ''}${f.fate ? ' foot-out' : ''}`;
  const point = {
    onPointerEnter: () => props.onPoint(true),
    onPointerLeave: () => props.onPoint(false),
  };
  if (!onPick)
    return (
      <div {...point} class={cls} style={shape} title={f.detail} role="img" aria-label={f.detail}>
        {inner}
      </div>
    );
  return (
    <button
      {...point}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && props.onPoint(true)}
      onBlur={() => props.onPoint(false)}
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
