import type { Action } from '../../../game/cwn/combat/actions.ts';
import { reasonText, type OrderRow } from '../../../render/foot/foot-orders.ts';

/** Everything a row says, and why it can't be given, for a tooltip and screen readers. */
function wordsOf(r: OrderRow): string {
  const { odds } = r;
  return [
    `${r.name}: ${r.detail}`,
    ...(r.chance ? [`${r.chance} to work`] : []),
    `uses ${r.uses}`,
    ...(odds ? [`${odds.hit} to hit`, `${odds.dice} damage, ${odds.range}`, ...odds.notes] : []),
    ...(r.why ? [reasonText(r.why)] : []),
  ].join(', ');
}

/** One order: its key, what it is given with and spends, and its odds. */
function Row(props: { row: OrderRow; onAct: (a: Action) => void }) {
  const { row: r, onAct } = props;
  const { odds } = r;
  const notes = r.why ? reasonText(r.why) : odds?.notes.join(' · ');
  return (
    <button
      type="button"
      class={odds ? 'foot-order' : 'foot-order foot-order-plain'}
      disabled={r.why !== null}
      aria-label={wordsOf(r)}
      title={wordsOf(r)}
      onClick={() => onAct(r.action)}
    >
      <kbd aria-hidden="true">{r.key?.toUpperCase()}</kbd>
      <span class="foot-order-what">
        <b>{r.name}</b>
        <span class="foot-order-detail">
          <span class="foot-order-uses-short">{r.uses} · </span>
          {r.detail}
        </span>
      </span>
      <span class="foot-order-uses">{r.uses}</span>
      {odds && (
        <>
          <span class="foot-order-hit">{odds.hit}</span>
          <span class="foot-order-damage">
            <b>{odds.dice}</b> <span>{odds.range}</span>
          </span>
        </>
      )}
      {notes && <span class="foot-order-notes">{notes}</span>}
    </button>
  );
}

/** A team move, in as little room as will do: its key, its name, and its chance to hit. */
function TeamOrder(props: { row: OrderRow; onAct: (a: Action) => void }) {
  const { row: r } = props;
  return (
    <button
      type="button"
      class="foot-team-order"
      aria-label={wordsOf(r)}
      title={wordsOf(r)}
      onClick={() => props.onAct(r.action)}
    >
      <kbd aria-hidden="true">{r.key?.toUpperCase()}</kbd>
      <b>{r.name}</b>
      <span>{r.chance ?? r.odds?.hit ?? r.uses}</span>
    </button>
  );
}

/** Orders as a table, one to a row, with a heading for each column. */
export function OrderRows(props: {
  rows: readonly OrderRow[];
  onAct: (a: Action) => void;
  /** With the column headings, where there's room. */
  headed?: boolean;
}) {
  const rows = props.rows.filter((r) => !r.team);
  const team = props.rows.filter((r) => r.team);
  const odds = rows.some((r) => r.odds);
  return (
    <div class="foot-orders-table">
      {props.headed && (
        <div class="foot-orders-head" aria-hidden="true">
          <span>Order</span>
          <span>Uses</span>
          {odds && <span>To hit</span>}
          {odds && <span>Damage</span>}
        </div>
      )}
      <ul class="foot-orders-list">
        {rows.map((r) => (
          <li key={r.id} class={r.long && 'foot-order-long'}>
            <Row row={r} onAct={props.onAct} />
          </li>
        ))}
      </ul>
      {team.length > 0 && (
        <ul class="foot-team-orders" aria-label="With the crew">
          {team.map((r) => (
            <li key={r.id}>
              <TeamOrder row={r} onAct={props.onAct} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
