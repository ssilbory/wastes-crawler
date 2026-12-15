import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { deckOf, fileSlots } from '../../game/cwn/hacking.ts';
import { writeRoom, writtenCount } from '../../game/cwn/wastes/codesmith.ts';
import {
  moveCode,
  placeOf,
  RELOAD_MINUTES,
  stickSlots,
  transferBlock,
  type ProgramPlace,
} from '../../game/cwn/wastes/storage.ts';
import type { Rng } from '../../rules/rng.ts';
import { cwn, programName, wastesCtx } from './data.ts';
import { InventoryTile } from './InventoryTile.tsx';

const PLACE_NAMES = { stick: 'memory stick', deck: 'deck', rig: 'rig library' };
const MOVES: Record<ProgramPlace, readonly ProgramPlace[]> = {
  deck: ['rig', 'stick'],
  stick: ['deck', 'rig'],
  rig: ['deck', 'stick'],
};

/** A move's button text, and its accessible name with the program in it. */
function moveLabel(from: ProgramPlace, to: ProgramPlace, program: string, minutes: number) {
  if (to === 'rig') return { text: 'To rig', name: `Return ${program} to rig` };
  if (to === 'stick') return { text: 'Offload', name: `Offload ${program}` };
  const verb = from === 'stick' ? 'Reload' : 'Load';
  if (!minutes) return { text: verb, name: `${verb} ${program}` };
  return { text: `${verb} · ${minutes} min`, name: `${verb} ${program} in ${minutes} minutes` };
}

/** Where an operator's programs are, and moving them between the deck, sticks, and the rig. */
export function DeckStorage(props: {
  operator: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { operator: o, world } = props;
  const [notice, setNotice] = useState('');
  const deck = deckOf(cwn, o);
  const slots = stickSlots(o);
  const files = fileSlots(world, o);
  const used = o.loaded.length + files;
  const blocked = transferBlock(world, o.id);
  const room = writeRoom(o);
  const written = writtenCount(o);
  const move = (id: string, destination: ProgramPlace) =>
    props.play((w, rng) => {
      const error = moveCode(wastesCtx, w, rng, o.id, id, destination);
      setNotice(error ?? `Moved ${programName(id)} to ${PLACE_NAMES[destination]}.`);
      return null;
    });

  if (!deck && !slots && !o.programs.length && !files) return null;
  const inPlace = (place: ProgramPlace) =>
    o.programs.filter((p) => placeOf(wastesCtx, o, p.id) === place);
  const full: Record<ProgramPlace, boolean> = {
    deck: !deck || used >= deck.memory,
    stick: o.onStick.length >= slots,
    rig: false,
  };

  function moves(from: ProgramPlace): readonly ProgramPlace[] {
    if (blocked || (world.crawl && from === 'rig')) return [];
    return MOVES[from].filter((to) => (to === 'stick' ? slots > 0 : to === 'deck' || !world.crawl));
  }

  function list(place: ProgramPlace, title: string) {
    const items = inPlace(place);
    if (!items.length && place === 'rig') return null;
    return (
      <div role="group" aria-label={title}>
        <h3 class="gear-name">
          {place === 'rig' && <InventoryTile icon="rig" />}
          {title}
        </h3>
        {!items.length && <p class="hint">No programs stored.</p>}
        <ul>
          {items.map(({ id, kind, from }) => (
            <li key={id} data-inventory-key={`program:${id}`} tabIndex={-1}>
              <span class="gear-name">
                <InventoryTile icon={kind} />
                <span>
                  {programName(id)}{' '}
                  <small>
                    {kind}
                    {from === 'written' && ' · written'}
                  </small>
                </span>
              </span>
              <span class="program-actions">
                {moves(place).map((to) => {
                  const label = moveLabel(
                    place,
                    to,
                    programName(id),
                    world.crawl ? RELOAD_MINUTES : 0,
                  );
                  return (
                    <button
                      key={to}
                      type="button"
                      disabled={full[to]}
                      aria-label={label.name}
                      aria-describedby={full[to] ? `${to}-full` : undefined}
                      onClick={() => move(id, to)}
                    >
                      {label.text}
                    </button>
                  );
                })}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const hints: ComponentChildren[] = [];
  if (room > 0 || written > 0) hints.push(`${written} of ${room} written programs kept up.`);
  if (files > 0) hints.push(`Paydata takes up ${files} ${files === 1 ? 'slot' : 'slots'}.`);
  if (blocked) hints.push(blocked);
  else {
    if (full.deck && (deck || o.programs.length > 0))
      hints.push(
        <span id="deck-full">
          {deck
            ? 'Deck full. Move a program off it before loading another or copying a file.'
            : 'Programs load only onto a deck in use.'}
        </span>,
      );
    if (!slots) hints.push('Buy a memory stick at a trade post to offload programs in a site.');
    else if (full.stick)
      hints.push(<span id="stick-full">Memory stick full. Free a slot before offloading.</span>);
  }

  return (
    <section class="deck-storage" aria-label="Program storage">
      <div class="storage-summary">
        {deck && (
          <Capacity device="deck" used={used} total={deck.memory}>
            {' '}
            · CPU {deck.cpu} · Shielding {deck.shielding}
          </Capacity>
        )}
        {slots > 0 && <Capacity device="stick" used={o.onStick.length} total={slots} />}
      </div>
      {hints.length > 0 && (
        <p class="hint">
          {hints.map((hint, i) => (
            <span key={i}>{hint} </span>
          ))}
        </p>
      )}
      <div class="program-groups">
        {deck && list('deck', 'Loaded on ' + deck.name)}
        {(slots > 0 || inPlace('rig').length > 0) && (
          <div>
            {slots > 0 && list('stick', 'Memory stick')}
            {list('rig', 'Rig library')}
          </div>
        )}
      </div>
      <span role="status">{notice}</span>
    </section>
  );
}

function Capacity({
  device,
  used,
  total,
  children,
}: {
  device: 'deck' | 'stick';
  used: number;
  total: number;
  children?: ComponentChildren;
}) {
  const free = Math.max(0, total - used);
  return (
    <div class={`capacity ${device}`}>
      <InventoryTile icon={device} />
      <div>
        <span>
          {device === 'deck' ? 'Deck memory' : 'Memory stick storage'} {used}/{total}
          {children}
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
