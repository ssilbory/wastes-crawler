import { leaveNewSmallest } from '../../game/world/party-load.ts';
import type { World } from '../../game/world/types.ts';
import { ladenView } from '../../render/stash-view.ts';
import { data } from '../builder/data.ts';
import { FreedPopOut, freedOpen } from './FreedPanel.tsx';
import { LockPopOut } from './LockPopOut.tsx';
import { PagedCard } from '../PagedCard.tsx';
import { useOpenLine } from './ItemLine.tsx';
import { StashLines } from './StashPanel.tsx';

/** Whether a pickup waits on the party to choose what to leave, once the encounter is over. */
export const ladenOpen = (w: World): boolean => !w.encounter && ladenView(w, data) !== null;

/** Too laden (docs/rules-adaptation.md, Party stash): choose what to leave before moving on. */
export function LadenPopOut(props: { world: World; hidden: boolean; onChange: () => void }) {
  const view = ladenView(props.world, data);
  if (!view || props.hidden || props.world.encounter) return null;
  return <LadenCard world={props.world} view={view} onChange={props.onChange} />;
}

/** Apart, so each pickup starts with every line closed. */
function LadenCard(props: {
  world: World;
  view: NonNullable<ReturnType<typeof ladenView>>;
  onChange: () => void;
}) {
  const { world: w, view } = props;
  const lines = useOpenLine();
  return (
    <PagedCard
      class="panel"
      label="Too laden"
      follow
      foot={
        <button
          type="button"
          onClick={() => {
            leaveNewSmallest(w, data);
            props.onChange();
          }}
        >
          Leave the smallest new ones
        </button>
      }
    >
      <p>
        {view.over} The party picked up {view.fresh}. Choose what to leave behind, old or new,
        before moving on.
      </p>
      <section ref={lines.box} aria-label="Stash" tabIndex={-1}>
        <StashLines world={w} lines={lines} onChange={props.onChange} />
      </section>
    </PagedCard>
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
