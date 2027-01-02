import { useState } from 'preact/hooks';
import { setDestination } from '../../game/world/plans.ts';
import { abandonQuest } from '../../game/world/quest-board.ts';
import type { World } from '../../game/world/types.ts';
import { questRows, type QuestRow } from '../../render/window-rows.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { PanelList } from './PanelPages.tsx';

/**
 * Quests under way, with their current steps, and freed captives being taken home (Sam's call).
 * With neither it shows nothing, so it takes no room; the quarter's plan says where to find a
 * quest instead (QuarterPanel.tsx).
 */
export function QuestLog(props: { world: World; onChange: () => void }) {
  const w = props.world;
  const [message, setMessage] = useState<string | null>(null);
  const rows = questRows(w, data);
  if (rows.length === 0) return null;
  const actions = ({ name, course, drops }: QuestRow) => (
    <>
      {course && (
        <button
          type="button"
          class="secondary"
          aria-label={`Set course for ${name}`}
          onClick={() => {
            const ok = setDestination(w, data, course);
            setMessage(ok ? null : 'No known way leads there yet.');
            props.onChange();
          }}
        >
          Set course
        </button>
      )}
      {drops && (
        <ConfirmButton
          // An armed one never carries over to the next quest picked.
          key={drops}
          class="secondary"
          label={`Abandon ${name}`}
          confirm="Abandon for good"
          onConfirm={() => {
            const r = abandonQuest(w, data, drops);
            setMessage(r.ok ? null : r.reason);
            props.onChange();
          }}
        >
          Abandon
        </ConfirmButton>
      )}
    </>
  );
  return (
    <PanelList label="Quests" message={message}>
      <ListDetail label="Quests" items={rows} text={(r) => lines([r.status])} actions={actions} />
    </PanelList>
  );
}
