import { useState } from 'preact/hooks';
import type { ItemLocation } from '../../data/schemas/index.ts';
import type { World } from '../../game/world/types.ts';
import { giftChoices, type GearLine } from '../../render/inventory-view.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { CharacterPortrait, conditionOf } from './CharacterPortrait.tsx';

const MOVES: [ItemLocation, string][] = [
  ['worn', 'Wear'],
  ['readied', 'Ready'],
  ['stowed', 'Stow'],
];

/** What can be done with one line of gear: how many, then move, give, drop, and salvage. */
export function GearActions(props: {
  world: World;
  memberId: string;
  line: GearLine;
  /** Who would salvage it, or why no one can here. */
  salvager: { name: string } | { why: string };
  disabled: boolean;
  onMove: (location: ItemLocation, quantity: number) => void;
  onGive: (to: string, quantity: number) => void;
  onDrop: (quantity: number) => void;
  onSalvage: (quantity: number) => void;
}) {
  const { world: w, line, disabled, salvager } = props;
  const [count, setCount] = useState(line.quantity);
  const n = Math.min(Math.max(1, Math.floor(count) || 1), line.quantity);
  const stack = line.quantity > 1;
  const gifts = giftChoices(w, data, props.memberId, line.index, n);
  const step = (by: number, name: string, sign: string) => (
    <button
      type="button"
      aria-label={name}
      aria-disabled={n + by < 1 || n + by > line.quantity}
      onClick={() => setCount(Math.min(Math.max(1, n + by), line.quantity))}
    >
      {sign}
    </button>
  );
  return (
    <>
      <div class="item-moves">
        {stack && (
          <span class="how-many" role="group" aria-label="How many">
            {step(-1, 'One fewer', '−')}
            <input
              type="number"
              min={1}
              max={line.quantity}
              value={count}
              aria-label={`How many ${line.name}`}
              onInput={(e) => setCount(Number((e.target as HTMLInputElement).value))}
              onBlur={() => setCount(n)}
            />
            {step(1, 'One more', '+')}
            <span>of {line.quantity}</span>
          </span>
        )}
        {MOVES.filter(
          ([place]) => place !== line.location && (place !== 'worn' || line.wearable),
        ).map(([place, label]) => (
          <button
            key={place}
            type="button"
            disabled={disabled}
            onClick={() => props.onMove(place, n)}
          >
            {label}
          </button>
        ))}
        <ConfirmButton
          // Another number asks afresh, here and to salvage.
          key={`drop-${n}`}
          confirm={stack ? `Drop ${n} for good` : 'Drop for good'}
          disabled={disabled}
          onConfirm={() => props.onDrop(n)}
        >
          Drop
        </ConfirmButton>
        {line.salvage && 'name' in salvager && (
          <ConfirmButton
            key={`salvage-${n}`}
            confirm={`${salvager.name} breaks ${stack ? n : 'it'} down`}
            disabled={disabled}
            onConfirm={() => props.onSalvage(n)}
          >
            Salvage ({line.salvage} each)
          </ConfirmButton>
        )}
      </div>
      {line.salvage && 'why' in salvager && <p class="hint">{salvager.why}</p>}
      {gifts.length > 0 && !disabled && (
        <div class="give-to" role="group" aria-label={`Give ${line.name} to`}>
          <p class="hint">Give {stack ? `${n} ` : ''}to:</p>
          <div class="give-choices">
            {gifts.map((g) => {
              const m = w.members.find((x) => x.id === g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  // The game itself refuses it, and says why.
                  aria-disabled={g.load === null}
                  onClick={() => props.onGive(g.id, n)}
                >
                  {m && <CharacterPortrait character={m.character} now={conditionOf(m)} />}
                  <span>
                    <strong>{g.name}</strong> {g.load && <small>{g.load}</small>}{' '}
                    {g.warning && <small class="warning">{g.warning}</small>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
