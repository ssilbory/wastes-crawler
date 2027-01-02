import { castRescue, finishMending, tendRound } from '../../game/combat/aftermath.ts';
import type { Battle } from '../../game/combat/types.ts';
import { patientRows } from '../../render/fighters-view.ts';
import { useDoubleClickGuard } from '../double-click.ts';
import { ListDetail } from '../ListDetail.tsx';

/**
 * After a won fight, while healing magic could still save the dying: use it, or let the party keep
 * making Heal checks for another round (docs/rules-adaptation.md, Combat engine). With no one
 * dying, healing magic for the wounded, until the player is done (Sam's call).
 */
export function RescuePanel(props: {
  battle: Battle;
  /** A number that changes each time something is done. */
  turn: number;
  onTend: (step: () => void) => void;
}) {
  const { battle: b, turn, onTend } = props;
  // A double click must not spend a second round, or cast what takes a spell's place.
  const guard = useDoubleClickGuard();
  const { dying, patients } = patientRows(b);
  const title = dying ? 'Tend the dying' : 'Heal the wounded';
  return (
    <section
      class="panel rescue"
      aria-label={title}
      tabIndex={-1}
      data-row={turn}
      onClickCapture={guard}
    >
      <div class="rescue-head">
        <h3>{title}</h3>
        {dying && <p class="hint">Use healing magic now, or keep trying Heal checks.</p>}
      </div>
      <ListDetail
        key={title}
        label="Patients"
        items={patients}
        text={(p) => (
          <>
            <p>{p.text}</p>
            <div class="rescue-heals" data-row={turn}>
              {p.heals.map((r) => (
                <button
                  key={`${r.caster}-${r.magic}`}
                  type="button"
                  onClick={() => onTend(() => castRescue(b, r))}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </>
        )}
      />
      <div class="actions rescue-foot">
        <button
          type="button"
          onClick={() => onTend(() => (dying ? tendRound(b) : finishMending(b)))}
        >
          {dying ? 'Keep trying Heal checks' : 'Done healing'}
        </button>
      </div>
    </section>
  );
}
