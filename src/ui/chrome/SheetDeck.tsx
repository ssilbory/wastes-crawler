import type { ComponentChildren } from 'preact';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dropProgram } from '../../game/cwn/wastes/codesmith.ts';
import { moveCode } from '../../game/cwn/wastes/storage.ts';
import { codeRoom, programNotes, programRows } from '../../render/program-rows.ts';
import { ConfirmButton } from '../confirm.tsx';
import type { Act } from './CharacterDialog.tsx';
import { wastesCtx as ctx } from './data.ts';
import { InventoryTile } from './InventoryTile.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';

const PLACE_NAMES = { stick: 'memory stick', deck: 'deck', rig: 'rig library' };

/** Where an operator's programs are, and moving them between the deck, sticks, and the rig. */
export function SheetDeck(props: { operator: Operator; world: WastesWorld; act: Act }) {
  const { operator: o, world, act } = props;
  const { deck, stick } = codeRoom(ctx, world, o);
  const notes = programNotes(ctx, world, o);
  return (
    <section class="wastes-panel" aria-label="Program storage">
      {(deck || stick) && (
        <div class="storage-summary">
          {deck && (
            <Capacity device="deck" used={deck.used} total={deck.memory}>
              {' '}
              · CPU {deck.cpu} · Shielding {deck.shielding}
            </Capacity>
          )}
          {stick && <Capacity device="stick" used={stick.used} total={stick.slots} />}
        </div>
      )}
      <ListDetail
        label="Programs"
        items={programRows(ctx, world, o)}
        row={(p) => (
          <span class="gear-name">
            <InventoryTile icon={p.kind} />
            <span>{p.line}</span>
          </span>
        )}
        empty={['No programs stored.', ...notes].join(' ')}
        text={(p) => lines([...p.text.slice(0, 1), ...notes, ...p.text.slice(1)])}
        actions={(p) => (
          <>
            {p.moves.map((m) => (
              <button
                key={m.to}
                type="button"
                disabled={m.full}
                aria-label={m.name}
                onClick={() =>
                  act(
                    (w, rng) => moveCode(ctx, w, rng, o.id, p.id, m.to),
                    `Moved ${p.name} to ${PLACE_NAMES[m.to]}.`,
                  )
                }
              >
                {m.text}
              </button>
            ))}
            {p.drops && (
              <ConfirmButton
                key={p.id}
                class="secondary"
                label={`Drop ${p.name}`}
                confirm={`Drop ${p.name} for good`}
                onConfirm={() => act((w) => dropProgram(w, o.id, p.id), `Dropped ${p.name}.`)}
              >
                Drop
              </ConfirmButton>
            )}
          </>
        )}
      />
    </section>
  );
}

function Capacity(props: {
  device: 'deck' | 'stick';
  used: number;
  total: number;
  children?: ComponentChildren;
}) {
  const { device, used, total } = props;
  const free = Math.max(0, total - used);
  return (
    <div class={`capacity ${device}`}>
      <InventoryTile icon={device} />
      <div>
        <span>
          {device === 'deck' ? 'Deck memory' : 'Memory stick storage'} {used}/{total}
          {props.children}
        </span>
        <div
          class="slot-meter"
          aria-hidden="true"
          style={{ '--slots': total, '--used': Math.min(used, total) }}
        >
          <i />
        </div>
        <small>{free ? `${free} free` : 'Full'}</small>
      </div>
    </div>
  );
}
