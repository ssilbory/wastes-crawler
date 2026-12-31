import { moveToSlot } from '../../game/world/formation.ts';
import type { World } from '../../game/world/types.ts';
import { formationView } from '../../render/formation-view.ts';
import { SlotSelect } from '../arena/SlotSelect.tsx';
import { Pages } from '../Pages.tsx';

/** Two rows of four slots; picking someone for a slot swaps them with whoever stands there. */
export function FormationPanel(props: { world: World; onChange: () => void }) {
  const view = formationView(props.world);
  return (
    <section class="panel" aria-label="Formation">
      <Pages label="The rows" follow>
        <h3>Formation</h3>
        <p class="hint">
          Each rear slot is shielded by the slot ahead of it. Characters in front fight in melee.
        </p>
        {view.rows.map((r, i) => (
          <div class="picker-row" key={r.name}>
            <span class="row-name">
              {r.name}
              {i > 0 && <span class="row-shield">: each shielded by its number in front</span>}
            </span>
            <div class="formation-slots">
              {r.slots.map((s) => (
                <SlotSelect
                  key={`${s.row}-${s.column}`}
                  row={r.name}
                  number={s.column + 1}
                  value={s.id ?? ''}
                  name={view.people.find((p) => p.id === s.id)?.name ?? 'Empty'}
                  onPick={(id) => {
                    if (id && moveToSlot(props.world, id, s.row, s.column)) props.onChange();
                  }}
                >
                  {s.id === null && <option value="">Empty</option>}
                  {view.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </SlotSelect>
              ))}
            </div>
          </div>
        ))}
      </Pages>
    </section>
  );
}
