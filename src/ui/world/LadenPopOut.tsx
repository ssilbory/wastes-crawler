import { leaveNewSmallest } from '../../game/world/party-load.ts';
import type { World } from '../../game/world/types.ts';
import { ladenView } from '../../render/stash-view.ts';
import { data } from '../builder/data.ts';
import { FreedPopOut, freedOpen } from './FreedPanel.tsx';
import { LockPopOut } from './LockPopOut.tsx';
import { PopOut } from './PopOut.tsx';
import { StashPanel } from './StashPanel.tsx';

/** Whether a pickup waits on the party to choose what to leave, once the encounter is over. */
export const ladenOpen = (w: World): boolean => !w.encounter && ladenView(w, data) !== null;

/** Too laden (docs/rules-adaptation.md, Party stash): choose what to leave before moving on. */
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

/** The freed captive, Too laden, and lock prompts, one at a time, once no earlier ask is open. */
export function ChoicePopOuts(props: {
  world: World;
  blocked: boolean;
  onChange: () => void;
  onReport?: (text: string) => void;
}) {
  const { world: w, blocked, onChange } = props;
  return (
    <>
      {freedOpen(w) && !blocked && <FreedPopOut world={w} onChange={onChange} />}
      <LadenPopOut world={w} hidden={blocked || freedOpen(w)} onChange={onChange} />
      <LockPopOut
        onReport={props.onReport}
        world={w}
        hidden={blocked || ladenOpen(w)}
        onChange={onChange}
      />
    </>
  );
}
