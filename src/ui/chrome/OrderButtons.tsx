import type { Action } from '../../game/cwn/combat/actions.ts';
import { ORDER_KEYS, type Command } from '../../render/cwn-commands.ts';
import { Select } from '../builder/Field.tsx';

/**
 * The numbered orders by kind, a column each. `orders` is the whole numbered list, so a number
 * means the same order on every tab; `shows` says which of them this tab has.
 */
export function OrderButtons(props: {
  orders: readonly Command[];
  shows: (c: Command) => boolean;
  /** Those in need of first aid, and the one the order is for. */
  dying: readonly { id: string; name: string }[];
  onPatient: (id: string) => void;
  onAct: (a: Action) => void;
}) {
  const { orders, dying } = props;
  const groups = [...new Set(orders.filter(props.shows).map((x) => x.group))];
  return (
    <>
      {groups.map((g) => (
        <div key={g} class="cmd-group" role="group" aria-label={g}>
          <h3>{g}</h3>
          {orders.map((x, i) =>
            x.group !== g ? null : (
              <button
                key={i}
                type="button"
                class="cmd"
                disabled={x.why !== null}
                title={x.why ?? undefined}
                onClick={() => props.onAct(x.action)}
              >
                {ORDER_KEYS[i] && <kbd aria-hidden="true">{ORDER_KEYS[i]}</kbd>}
                {x.label}
              </button>
            ),
          )}
          {g === 'Aid' && dying.length > 1 && (
            <Select
              label="Dying"
              value={patientOf(orders)}
              placeholder={false}
              options={dying.map((d) => ({ value: d.id, label: d.name }))}
              onChange={props.onPatient}
            />
          )}
        </div>
      ))}
    </>
  );
}

/** Whom the one first aid order helps. */
const patientOf = (orders: readonly Command[]): string =>
  orders.map(({ action }) => (action.kind === 'first-aid' ? action.target : '')).join('');
