import { boutBlocked, startBout, type BoutStart } from '../../game/world/arena.ts';
import type { World } from '../../game/world/types.ts';
import { boutRows } from '../../render/town-rows.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

type Started = Extract<BoutStart, { ok: true }>;

const RULES =
  'One bout a day, with the party as it stands. Against people the loser yields and the fallen are pulled out alive but Frail; against monsters it is to the death.';

/** The town arena's card: prize fights to yield, and monsters to the death. */
export function ArenaTab(props: { world: World; act: Act; onBout: (start: Started) => void }) {
  const w = props.world;
  const blocked = boutBlocked(w, data);
  return (
    <TownPanel label="Arena">
      <ListDetail
        label="Bouts"
        items={boutRows(w, data)}
        empty={`There is no arena here. ${RULES}`}
        text={(i) => lines([...i.text, blocked])}
        note={RULES}
        actions={(i) => (
          <button
            type="button"
            disabled={blocked !== null}
            onClick={() =>
              props.act(() => {
                const r = startBout(w, data, i.key);
                if (!r.ok) return r;
                props.onBout(r);
                return { ok: true };
              })
            }
          >
            Fight
          </button>
        )}
      />
    </TownPanel>
  );
}
