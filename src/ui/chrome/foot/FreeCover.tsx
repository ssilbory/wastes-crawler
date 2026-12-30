import type { FreeCell } from '../../../render/foot/foot-scene.ts';
import type { FreeSpot } from '../../../render/foot/foot-cover.ts';
import { CoverBadge } from './CoverBadge.tsx';

/** A tag over free cover, and all of the piece to press when the one acting can move there. */
export function FreeCover(props: {
  at: FreeCell;
  of: FreeSpot;
  /** Only room for the number. */
  small: boolean;
  picked: boolean;
  onPick: (() => void) | null;
}) {
  const { of, picked, onPick } = props;
  const { cell, tag } = props.at;
  const words = `${of.words}, free, at ${of.band} range`;
  const shape = { left: cell.x, top: cell.y, width: cell.w, height: cell.h };
  const inner = (
    <span
      class="foot-free-tag"
      style={{ left: tag.x - cell.x, width: tag.w, height: tag.h }}
      data-box
    >
      {!props.small && 'Free'}
      <CoverBadge of={of} />
    </span>
  );
  const cls = `foot-free${picked ? ' foot-free-picked' : ''}`;
  if (!onPick)
    return (
      <div class={cls} style={shape} title={words} role="img" aria-label={words}>
        {inner}
      </div>
    );
  return (
    <button
      type="button"
      class={`${cls} foot-free-open`}
      style={shape}
      title={words}
      aria-label={words}
      aria-pressed={picked}
      onClick={onPick}
    >
      {inner}
    </button>
  );
}
