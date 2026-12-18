import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { rejoinRig } from '../../game/cwn/wastes/leave.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { sentence } from '../../render/job-view.ts';
import { rigFacts } from '../../render/split-view.ts';
import { parkedRig } from '../../render/wastes-split.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import './leave-rig.css';
import './wastes-page.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** The status bar's button for the parked rig, with a dot for news not read yet. */
export function RigChip(props: { news: boolean; onOpen: () => void }) {
  return (
    <button type="button" class="rig-chip" aria-haspopup="dialog" onClick={props.onOpen}>
      Rig parked
      {props.news && (
        <>
          <span class="due-dot" aria-hidden="true" />
          <span class="sr-only"> · News from the rig</span>
        </>
      )}
    </button>
  );
}

/** Getting back in the parked rig, and why not now; as a main button, only when it can. */
export function BackInRig(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  main?: boolean;
}) {
  const { ctx, world, play } = props;
  const problem = parkedRig(ctx, world)?.problem ?? null;
  if (props.main && problem) return null;
  return (
    <>
      <button
        type="button"
        class="create"
        disabled={problem !== null}
        aria-describedby={problem ? 'back-in-rig' : undefined}
        onClick={() => play((w, rng) => rejoinRig(ctx, w, rng))}
      >
        Back in the rig
      </button>
      {problem && (
        <span id="back-in-rig" class="hint">
          {sentence(problem)}
        </span>
      )}
    </>
  );
}

/** The parked rig: where it is, how it fares, who is there, and what its last night brought. */
export function RigPopup(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onClose: () => void;
  /** Picks a hex on the map, or null while nothing can be picked. */
  onCourse: ((to: Hex) => void) | null;
}) {
  const { ctx, world, onClose, onCourse } = props;
  const rig = parkedRig(ctx, world);
  if (!rig) return null;
  return (
    <Popup
      size="screen"
      class="wastes-popup rig-popup"
      label="The parked rig"
      title="The parked rig"
      onClose={onClose}
    >
      <Pages
        label="About the parked rig"
        foot={
          <div class="actions">
            <BackInRig
              ctx={ctx}
              world={world}
              play={(fn) => {
                onClose();
                props.play(fn);
              }}
            />
            {onCourse && rig.walk && rig.walk.hexes > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCourse(rig.at);
                }}
              >
                Set course
              </button>
            )}
          </div>
        }
      >
        <dl class="rig-facts">
          {rigFacts(ctx, world).map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Pages>
    </Popup>
  );
}
