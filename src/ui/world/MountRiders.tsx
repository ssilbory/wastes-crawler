import type { World } from '../../game/world/types.ts';
import { riderProblem } from '../../game/world/mounts.ts';
import { riderChoices, type AnimalView } from '../../render/mounts-view.ts';
import { data } from '../builder/data.ts';
import { CharacterPortrait, conditionOf } from './CharacterPortrait.tsx';
import { EmptySaddle } from './MountFigure.tsx';

/** A member's face, or an empty saddle. */
export function RiderFace(props: { world: World; id: string | null }) {
  const m = props.world.members.find((x) => x.id === props.id);
  return m ? <CharacterPortrait character={m.character} now={conditionOf(m)} /> : <EmptySaddle />;
}

/** Everyone who could take a mount's saddle, where they ride now, and why the rest can't. */
export function MountRiders(props: {
  world: World;
  animal: AnimalView;
  onPick: (memberId: string | null) => void;
}) {
  const { world: w, animal: a } = props;
  // What stops every change is said once, not beside each name.
  const blocked = riderProblem(w, data, a.id, null);
  return (
    <div class="give-to" role="group" aria-label={`${a.name}'s rider`}>
      {blocked && <p class="hint">{blocked}</p>}
      <div class="give-choices">
        <button
          type="button"
          aria-pressed={a.saddle?.rider === null}
          aria-disabled={blocked !== null}
          onClick={() => props.onPick(null)}
        >
          <EmptySaddle />
          <span>
            <strong>No rider</strong> {a.saddle?.rider === null && <small>as now</small>}
          </span>
        </button>
        {riderChoices(w, data, a.id).map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.riding}
            // The game itself refuses it, and says why.
            aria-disabled={c.problem !== null}
            onClick={() => props.onPick(c.id)}
          >
            <RiderFace world={w} id={c.id} />
            <span>
              <strong>{c.name}</strong> {c.riding && <small>riding now</small>}
              {c.on && <small>on {c.on} now</small>}{' '}
              {!blocked && c.problem && <small class="warning">{c.problem}</small>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
