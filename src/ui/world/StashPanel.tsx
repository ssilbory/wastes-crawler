import { useState } from 'preact/hooks';
import { leaveComponent, leaveDie } from '../../game/world/party-load.ts';
import type { World } from '../../game/world/types.ts';
import { stashView, type StashLine } from '../../render/stash-view.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { PlaceMark } from './ItemIcon.tsx';
import { ItemLine, useOpenLine, type OpenLine } from './ItemLine.tsx';

/**
 * The purse, loot dice, and components the party carries in common, what they weigh, and leaving
 * some behind (docs/rules-adaptation.md, Party stash).
 */
export function StashPanel(props: { world: World; onChange: () => void }) {
  const lines = useOpenLine();
  return (
    <section ref={lines.box} class="panel stash-panel" aria-label="Stash" tabIndex={-1}>
      <StashLines {...props} lines={lines} />
    </section>
  );
}

/** The stash's heading and lines, for a list that also holds other lines. */
export function StashLines(props: { world: World; lines: OpenLine; onChange: () => void }) {
  const { world: w, lines } = props;
  const view = stashView(w, data);
  const [message, setMessage] = useState<string | null>(null);
  const leave = ({ key, leave: what }: StashLine) => {
    if (!what) return;
    const at = view.lines.findIndex((l) => l.key === key);
    const r =
      'sides' in what ? leaveDie(w, data, what.sides) : leaveComponent(w, data, what.component);
    setMessage(r.ok ? null : r.reason);
    // The same line while any are left, or the one that takes its place.
    const now = stashView(w, data).lines;
    const stay = now.some((l) => l.key === key);
    lines.settle(stay ? key : ((now[at] ?? now.at(-1))?.key ?? 'none'), stay);
    props.onChange();
  };
  return (
    <>
      <div class="place-group">
        <h3 class="place-head">
          <PlaceMark place="stash" /> Party stash
        </h3>
        <p class="hint">
          Purse {view.purse}. {view.weight}.
        </p>
      </div>
      {message && (
        <p class="bump" role="alert">
          {message}
        </p>
      )}
      {view.lines.length === 0 && <p class="hint">No loot, components or rations.</p>}
      <ul class="item-lines">
        {view.lines.map((line) => (
          <ItemLine
            key={line.key}
            id={line.key}
            icon={line.icon}
            name={line.name}
            count={line.count}
            load={line.load}
            place="stash"
            lines={line.leave && !w.encounter ? lines : undefined}
          >
            {line.leave && (
              <div class="item-moves">
                <ConfirmButton
                  // Leaving one from a stack asks afresh for the next.
                  key={line.count}
                  confirm="Leave it for good"
                  onConfirm={() => leave(line)}
                >
                  Leave {line.leave.one}
                </ConfirmButton>
              </div>
            )}
          </ItemLine>
        ))}
      </ul>
    </>
  );
}
