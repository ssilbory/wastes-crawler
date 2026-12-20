import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { driveIn } from '../../game/cwn/wastes/drive-in.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { driveInRows } from '../../render/raid-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { PagedCard } from './PagedCard.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * Driving into a held camp beside the crew (rules: Vehicle raids): what the lead told, who goes
 * in, and why the crew can't now. Its buttons stay in view; a long card pages.
 */
export function DriveInCard(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onClose: () => void;
}) {
  const { ctx, world, play, onClose } = props;
  const rows = driveInRows(ctx, world);
  return (
    <PagedCard
      label="Drive in"
      onClose={onClose}
      foot={rows.map((r) => (
        <button
          key={r.key}
          type="button"
          class="create"
          disabled={r.problem !== null}
          aria-describedby={r.problem ? `drive-in-${r.key}` : undefined}
          onClick={() => {
            onClose();
            play((w) => driveIn(ctx, w, r.key));
          }}
        >
          Drive into {r.name}
        </button>
      ))}
    >
      <p class="hint">
        Every defender left comes at the crew, in waves. Win, and the camp and its loot are the
        crew’s, but its vehicle is wrecked in the fight.
      </p>
      {rows.map((r) => (
        <section key={r.key} aria-label={r.name}>
          <h3>{r.name}</h3>
          <p>{r.detail}</p>
          {r.who && <p>{r.who}</p>}
          {r.problem && (
            <p id={`drive-in-${r.key}`} class="hint">
              {r.problem}
            </p>
          )}
        </section>
      ))}
    </PagedCard>
  );
}
