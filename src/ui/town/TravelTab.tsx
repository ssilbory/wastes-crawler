import { boardCoach } from '../../game/world/coach.ts';
import type { World } from '../../game/world/types.ts';
import { coachRows } from '../../render/town-rows.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const ROAD =
  'The coach keeps to the road, travels by day, and stops at waystations at night with meals and beds. Bandits and beasts sometimes waylay it.';

/** Coaches out of town (docs/rules-adaptation.md, Coach routes). */
export function TravelTab(props: { world: World; act: Act; onBoard: () => void }) {
  const w = props.world;
  return (
    <TownPanel label="Coaches">
      <ListDetail
        label="Coaches"
        items={coachRows(w, data)}
        empty={`No coach runs from here. ${ROAD}`}
        text={(i) => lines(i.text)}
        note={ROAD}
        actions={(i) => (
          <button
            type="button"
            onClick={() =>
              props.act(() => {
                const r = boardCoach(w, data, i.key);
                if (r.ok) props.onBoard();
                return r;
              })
            }
          >
            Board for {crowns(i.price)}
          </button>
        )}
      />
    </TownPanel>
  );
}
