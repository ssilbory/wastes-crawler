import type { DungeonAction, DungeonDeed } from '../../render/dungeon-actions.ts';
import { PagedCard } from '../PagedCard.tsx';
import { keysFor } from './dungeon-keys.ts';
import { JournalButton } from './JournalPanel.tsx';

function Deeds(props: { actions: readonly DungeonAction[]; onDeed: (deed: DungeonDeed) => void }) {
  return (
    <>
      {props.actions.map((a) => (
        <button
          key={a.key}
          type="button"
          class={a.lit ? 'create' : undefined}
          aria-keyshortcuts={a.deed.kind === 'climb' ? keysFor('stairs') : undefined}
          onClick={() => props.onDeed(a.deed)}
        >
          {a.label}
        </button>
      ))}
    </>
  );
}

/** What the party can do here; on a phone (`few`) only the likeliest, beside a button for the rest. */
export function DungeonActions(props: {
  actions: readonly DungeonAction[];
  few: boolean;
  onDeed: (deed: DungeonDeed) => void;
  onMore: () => void;
  onJournal: () => void;
}) {
  const { actions, few } = props;
  return (
    <>
      <Deeds actions={few ? actions.filter((a) => a.bar) : actions} onDeed={props.onDeed} />
      {few ? (
        <button type="button" aria-haspopup="dialog" onClick={props.onMore}>
          Actions
        </button>
      ) : (
        <JournalButton onOpen={props.onJournal} />
      )}
    </>
  );
}

/** The card behind Actions, with all of them and the journal. */
export function DungeonActionsCard(props: {
  actions: readonly DungeonAction[];
  onDeed: (deed: DungeonDeed) => void;
  onJournal: () => void;
  onClose: () => void;
}) {
  return (
    <PagedCard class="panel" label="Actions" onClose={props.onClose}>
      <div class="button-lines">
        <Deeds
          actions={props.actions}
          onDeed={(deed) => {
            props.onClose();
            props.onDeed(deed);
          }}
        />
        <JournalButton
          onOpen={() => {
            props.onClose();
            props.onJournal();
          }}
        />
      </div>
    </PagedCard>
  );
}
