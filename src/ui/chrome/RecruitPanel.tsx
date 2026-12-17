import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { joinCrew, joinLevel, joinProblem } from '../../game/cwn/wastes/recruit.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { ListDetail } from './ListDetail.tsx';

/** Roster operators who may join the game under way here (Sam's calls, Joining a game). */
export function RecruitPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  operators: readonly Operator[];
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  onCreate: (() => void) | null;
}) {
  const { ctx, world, play } = props;
  const rows = props.operators.map((o) => {
    const problem = joinProblem(ctx, world, o);
    const text = problem ?? `Joins at level ${joinLevel(world, o)}.`;
    return { key: o.id, name: o.name, line: `${o.name} · ${text}`, text, problem, operator: o };
  });
  return (
    <section class="panel wastes-panel" aria-label="Join the crew">
      <h2 class="sr-only">Join the crew</h2>
      <ListDetail
        label="On the roster"
        items={rows}
        note="Operators on the roster join for free while the rig has a seat. Each joins this game once."
        text={(r) => <p>{r.text}</p>}
        actions={(r) => (
          <>
            <button
              type="button"
              disabled={r.problem !== null}
              onClick={() => play((w, rng) => joinCrew(ctx, w, r.operator, rng))}
            >
              Join
            </button>
            {props.onCreate && (
              <button type="button" class="secondary" onClick={props.onCreate}>
                Character creation
              </button>
            )}
          </>
        )}
      />
    </section>
  );
}
