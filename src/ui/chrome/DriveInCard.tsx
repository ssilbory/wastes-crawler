import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { afterDriveIn, driveIn } from '../../game/cwn/wastes/drive-in.ts';
import { campName } from '../../game/cwn/wastes/hideouts.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { driveInRows } from '../../render/raid-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { PagedCard } from '../PagedCard.tsx';
import { ThreatLines } from './ThreatLines.tsx';
import { useWastesThreat } from './useWastesThreat.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** How the fight in a camp looks, weighed as it would be once the crew has driven in. */
function CampOdds(props: { ctx: WastesContext; world: WastesWorld; camp: string }) {
  const after = afterDriveIn(props.ctx, props.world, props.camp);
  const threat = useWastesThreat(props.ctx, after ?? props.world, after !== null);
  if (!after) return null;
  return (
    <div class="threat" aria-live="polite">
      <ThreatLines lines={threat} />
    </div>
  );
}

/**
 * Driving into a held camp beside the crew (rules: Vehicle raids): what the lead told, who goes
 * in, what the drive takes and how the fight looks, or why the crew can't now. Its buttons stay in
 * view; a long card pages.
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
          Drive into {campName(r)}
        </button>
      ))}
    >
      {rows.map((r) => (
        <section key={r.key} aria-label={r.name}>
          <h3>{r.name}</h3>
          <p>{r.detail}</p>
          {r.who && <p>{r.who}</p>}
          {r.cost && <p>{r.cost}</p>}
          {!r.problem && <CampOdds ctx={ctx} world={world} camp={r.key} />}
          {r.problem && (
            <p id={`drive-in-${r.key}`} class="hint">
              {r.problem}
            </p>
          )}
        </section>
      ))}
      <p class="hint">
        They come in waves or all at once. Beat them and any others run: the camp and its loot are
        the crew’s, and so is its vehicle if it still runs.
      </p>
    </PagedCard>
  );
}
