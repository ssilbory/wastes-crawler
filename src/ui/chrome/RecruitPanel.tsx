import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { joinCrew, joinLevel, joinProblem } from '../../game/cwn/wastes/recruit.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';

/** Roster operators who may join the game under way here (Sam's calls, Joining a game). */
export function RecruitPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  operators: readonly Operator[];
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  if (props.operators.length === 0) return null;
  return (
    <section class="sheet" aria-label="Join the crew">
      <h2>Join the crew</h2>
      <p class="hint">
        Operators on the roster join for free while the rig has a seat. Each joins this game once.
      </p>
      {props.operators.map((o) => {
        const problem = joinProblem(ctx, world, o);
        return (
          <div key={o.id} role="group" aria-label={o.name}>
            <h3>{o.name}</h3>
            <p>{problem ?? `Joins at level ${joinLevel(world, o)}.`}</p>
            <div class="actions">
              <button
                type="button"
                disabled={problem !== null}
                onClick={() => play((w, rng) => joinCrew(ctx, w, o, rng))}
              >
                Join
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
