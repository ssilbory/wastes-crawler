import { acceptQuest, turnInQuest } from '../../game/world/quest-board.ts';
import { decideSeal, type SealChoice } from '../../game/world/seal.ts';
import { townHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { boardRows, type BoardRow } from '../../render/town-rows.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const SEAL: [SealChoice, string][] = [
  ['destroy', 'Destroy the seal'],
  ['give', 'Give it to the council'],
  ['keep', 'Keep it'],
];

/** The town's mission givers and their quests (docs/rules-adaptation.md, Quests). */
export function QuestsTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  return (
    <TownPanel label="Quests">
      <ListDetail
        label="Quests"
        items={boardRows(w, data)}
        empty="No one here has work for the party."
        text={(i) => (
          <>
            {lines(i.text)}
            <p class="hint">
              <strong>{i.giver.name}:</strong> {i.giver.text}
            </p>
          </>
        )}
        actions={(i) => <BoardActions row={i} world={w} act={act} />}
      />
    </TownPanel>
  );
}

function BoardActions(props: { row: BoardRow; world: World; act: Act }) {
  const { world: w, act } = props;
  const { quest: q, seal, state } = props.row;
  if (seal)
    return (
      <>
        {SEAL.map(([choice, label]) => (
          <button
            key={choice}
            type="button"
            onClick={() => act(() => decideSeal(w, data, townHere(w, data).id, choice))}
          >
            {label}
          </button>
        ))}
      </>
    );
  if (!q || !state) return null;
  if (state === 'open')
    return (
      <button type="button" onClick={() => act(() => acceptQuest(w, data, q.id))}>
        Take on {q.name}
      </button>
    );
  if (!q.reward.raise)
    return (
      <button type="button" onClick={() => act(() => turnInQuest(w, data, q.id))}>
        Collect the reward
      </button>
    );
  return (
    <>
      {w.members
        .filter((m) => m.dead)
        .map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => act(() => turnInQuest(w, data, q.id, m.id))}
          >
            Raise {m.character.name}
          </button>
        ))}
    </>
  );
}
