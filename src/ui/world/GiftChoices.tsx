import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import { giftChoices } from '../../render/inventory-view.ts';
import { data } from '../builder/data.ts';
import { Confirm } from '../confirm.tsx';
import { CharacterPortrait, conditionOf } from './CharacterPortrait.tsx';

/** Who could be handed so many of a line. A gift that would pin its taker down asks once more. */
export function GiftChoices(props: {
  world: World;
  memberId: string;
  line: { index: number; name: string; quantity: number };
  count: number;
  onGive: (to: string) => void;
}) {
  const { world: w, line, count } = props;
  const [asked, setAsked] = useState<string | null>(null);
  const kept = useRef<HTMLButtonElement>(null);
  const [back, setBack] = useState<string | null>(null);
  // Keep takes its own button away, and the focus with it: back to the taker.
  useLayoutEffect(() => {
    if (back) kept.current?.focus();
    setBack(null);
  }, [back]);
  const gifts = giftChoices(w, data, props.memberId, line.index, count);
  if (gifts.length === 0) return null;
  return (
    <div class="give-to" role="group" aria-label={`Give ${line.name} to`}>
      <p class="hint">Give {line.quantity > 1 ? `${count} ` : ''}to:</p>
      <div class="give-choices">
        {gifts.map((g) => {
          const give = () => {
            setAsked(null);
            props.onGive(g.id);
          };
          if (g.ask && asked === g.id)
            return (
              <Confirm
                key={g.id}
                question={g.ask}
                confirm="Give anyway"
                onConfirm={give}
                onKeep={() => {
                  setAsked(null);
                  setBack(g.id);
                }}
              />
            );
          const m = w.members.find((x) => x.id === g.id);
          return (
            <button
              key={g.id}
              {...(back === g.id ? { ref: kept } : {})}
              type="button"
              // The game itself refuses it, and says why.
              aria-disabled={g.load === null}
              onClick={() => (g.ask ? setAsked(g.id) : give())}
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
  );
}
