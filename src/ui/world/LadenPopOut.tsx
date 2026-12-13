import { leaveNewSmallest } from '../../game/world/party-load.ts';
import type { World } from '../../game/world/types.ts';
import { ladenView } from '../../render/stash-view.ts';
import { data } from '../builder/data.ts';
import { PopOut } from './PopOut.tsx';
import { StashPanel } from './StashPanel.tsx';

/** Whether a pickup waits on the party to choose what to leave, once the encounter is over. */
export const ladenOpen = (w: World): boolean => !w.encounter && ladenView(w, data) !== null;

/**
 * A pickup too heavy to carry (docs/rules-adaptation.md, Party stash): the party leaves dice or
 * components behind, old or new, until it is no more too heavy than before, or leaves the new
 * pickup's smallest. It can't move on until it has chosen.
 */
export function LadenPopOut(props: { world: World; hidden: boolean; onChange: () => void }) {
  const w = props.world;
  const view = ladenView(w, data);
  if (!view || props.hidden || w.encounter) return null;
  return (
    <PopOut label="Too laden" modal>
      <section class="panel" aria-label="Too laden">
        <h3>Too laden</h3>
        <p>
          {view.over} The party picked up {view.fresh}. Choose what to leave behind, old or new,
          before moving on.
        </p>
        <StashPanel world={w} onChange={props.onChange} />
        <div class="actions">
          <button
            type="button"
            onClick={() => {
              leaveNewSmallest(w, data);
              props.onChange();
            }}
          >
            Leave the smallest new ones
          </button>
        </div>
      </section>
    </PopOut>
  );
}
