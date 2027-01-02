import type { ComponentChildren } from 'preact';
import type { Action } from '../../../game/cwn/combat/actions.ts';
import type { Combatant } from '../../../game/cwn/combat/types.ts';
import { placeIn } from '../../../render/foot/beats.ts';
import type { Hand } from '../../../render/foot/foot-hands.ts';
import type { OrderRow } from '../../../render/foot/foot-orders.ts';
import type { FootFighter } from '../../../render/foot/foot-view.ts';
import { plateName } from '../../../render/chip-name.ts';
import { hpLevel } from '../../../render/hp-level.ts';
import { PickRow } from '../../PickRow.tsx';
import { CoverBadge } from './CoverBadge.tsx';
import { OrderRows } from './OrderRows.tsx';
import { PlanGlyph } from './PlanTag.tsx';
import type { Telling } from './use-replay.ts';

/** Whom the orders are for: the one picked, with their health and what is known of them. */
function PickedCard(props: {
  of: FootFighter;
  on: boolean;
  /** Little room for a name. */
  short: boolean;
  onPick: () => void;
}) {
  const { of: f, on } = props;
  const notes = [
    ...(f.role ? [f.role] : []),
    f.stander.band,
    ...(f.cover ? [f.cover.words] : []),
    ...f.notes,
    ...(f.fate ? [f.fate] : []),
  ];
  // On a phone a pin shares the plan's line; elsewhere it is among the team moves.
  const pinned = props.short && f.pinned;
  return (
    <button
      type="button"
      class={`foot-card foot-card-${f.side}`}
      aria-pressed={on}
      title={f.detail}
      onClick={props.onPick}
    >
      <b>
        {f.leads && (
          <span class="foot-leads">
            <PlanGlyph of="leader" />
          </span>
        )}
        {props.short ? plateName(f.name, 12) : f.name}
      </b>
      <span class="foot-card-line">
        <span class={`hp-bar ${hpLevel(f.health * 100)}`} aria-hidden="true">
          <span style={{ width: `${Math.round(f.health * 100)}%` }} />
        </span>
        <span class="foot-hp">
          {f.hp}/{f.maxHp}
        </span>
        {f.cover && <CoverBadge of={f.cover} />}
      </span>
      {(f.plan || pinned) && (
        <span class="foot-card-plan" title={f.plan?.words}>
          {pinned && (
            <span class="foot-card-pinned">
              <PlanGlyph of="pinned" /> Pinned
            </span>
          )}
          {f.plan && <PlanGlyph of={f.plan.icon} />}
          {f.plan && <span>{pinned ? f.plan.brief : props.short ? f.plan.tag : f.plan.words}</span>}
        </span>
      )}
      {[...f.team, ...f.chips].map((m, i) => (
        <span key={i} class="foot-card-team" title={m.words}>
          <PlanGlyph of={m.icon} />
          <span>{m.words}</span>
        </span>
      ))}
      <span class="foot-card-notes">{notes.join(' · ')}</span>
    </button>
  );
}

/**
 * The acting operator's orders (Sam's call, 2026-12-26: click a foe, then give the order): who acts
 * and whom at, the weapon in hand, the numbered orders, More, and Done.
 */
export function FootPanel(props: {
  actor: Combatant;
  /** What they go by where there's little room. */
  short: string;
  /** The foe or friend picked, if one is. */
  picked: FootFighter | null;
  /** The foe aimed at, to go back to. */
  aimed: FootFighter | null;
  phone: boolean;
  hands: readonly Hand[];
  hand: number;
  rows: readonly OrderRow[];
  /** The operator's own orders show. */
  self: boolean;
  onSelf: () => void;
  onFoe: () => void;
  onHand: (key: string) => void;
  onAct: (a: Action) => void;
  onMore: () => void;
  /** Has the friend picked act instead, if they are one of the crew who can. */
  onTakeOver: (() => void) | null;
  /** The log or the last word on the turn, over Done. */
  side: ComponentChildren;
  done: ComponentChildren;
}) {
  const { actor: c, picked, aimed, phone, hands, hand } = props;
  const now = hands[hand];
  const other = picked ?? aimed;
  const weapon =
    hands.length > 1 ? (
      <PickRow
        label="Weapon"
        of="weapon"
        items={hands.map((h) => ({
          key: h.key,
          name: h.name,
          more: h.ammo && <small>{h.ammo}</small>,
        }))}
        picked={now?.key ?? null}
        onPick={props.onHand}
      />
    ) : (
      <p class="foot-weapon">
        {now?.name ?? 'Unarmed'} <small>{now?.ammo}</small>
      </p>
    );
  const more = (
    <button type="button" class="foot-more-button" aria-keyshortcuts="m" onClick={props.onMore}>
      <kbd aria-hidden="true">M</kbd>More…
    </button>
  );
  const takeOver = props.onTakeOver && (
    <button type="button" class="foot-take-over" onClick={props.onTakeOver}>
      Act as {picked?.short}
    </button>
  );
  return (
    <section
      class="sheet battle-orders foot-orders"
      aria-label={`${c.name}'s orders`}
      tabIndex={-1}
    >
      <div class="foot-who" role="group" aria-label="Orders to show">
        <button type="button" class="foot-self" aria-pressed={props.self} onClick={props.onSelf}>
          <b>{phone ? props.short : c.name}</b>{' '}
          <span>{c.pinned ? 'Pinned: can’t move' : 'Move or defend'}</span>
        </button>
        {!phone && weapon}
        {other && <PickedCard of={other} on={picked !== null} short={phone} onPick={props.onFoe} />}
      </div>
      <OrderRows key={c.id} rows={props.rows} onAct={props.onAct} headed={!phone} />
      <div class="foot-side">
        {phone && (props.onTakeOver ? takeOver : weapon)}
        {more}
        {!phone && props.onTakeOver && takeOver}
        {!phone && props.side}
        {props.done}
      </div>
    </section>
  );
}

/** The attack being told, in one line, and Skip. */
export function TellingPanel(props: { told: Telling }) {
  const { beats, at } = props.told;
  const { side, n, of } = placeIn(beats, at);
  return (
    <section
      class="sheet battle-orders foot-orders foot-telling"
      aria-label={side === 'enemy' ? "Foes' turn" : 'Your side'}
      tabIndex={-1}
    >
      <h2>
        {side === 'enemy' ? 'Foes’ turn' : 'Your side'}, {n} of {of}
      </h2>
      <p class="foot-told" role="status">
        {beats[at]?.text}
      </p>
      {/* Any press skips it (use-replay.ts): this one says so. */}
      <button type="button" class="create foot-skip">
        Skip
      </button>
    </section>
  );
}
