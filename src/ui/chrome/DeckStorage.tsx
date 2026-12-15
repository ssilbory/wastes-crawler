import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { deckOf, fileSlots } from '../../game/cwn/hacking.ts';
import { programs } from '../../game/cwn/wastes/codesmith.ts';
import {
  moveCode,
  RELOAD_MINUTES,
  stickSlots,
  transferBlock,
} from '../../game/cwn/wastes/storage.ts';
import type { Rng } from '../../rules/rng.ts';
import { cwn, wastesCtx } from './data.ts';
import { InventoryTile } from './InventoryTile.tsx';

const code = programs(wastesCtx);
const name = (id: string) => code.find((p) => p.id === id)?.name ?? id;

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
  const move = (id: string, destination: 'stick' | 'deck' | 'rig') =>
    props.play((w, rng) => {
      const error = moveCode(wastesCtx, w, rng, o.id, id, destination);
      const place = { stick: 'memory stick', deck: 'deck', rig: 'rig library' }[destination];
      setNotice(error ?? `Moved ${name(id)} to ${place}.`);
      return null;
    });

  if (!deck && !slots && !o.programs.length && !files) return null;
  const groups: Record<'stick' | 'deck' | 'rig', Operator['programs']> = {
    deck: [],
    stick: [],
    rig: [],
  };
  for (const p of o.programs) {
    const place = o.onStick.includes(p.id)
      ? 'stick'
      : deck && o.loaded.includes(p.id)
        ? 'deck'
        : 'rig';
    groups[place].push(p);
  }

  function list(place: keyof typeof groups, title: string) {
    const items = groups[place];
    if (!items.length && place === 'rig') return null;
    const available = !blocked && slots > 0 && !(world.crawl && place === 'rig');
    return (
      <div role="group" aria-label={title}>
        <h3 class="gear-name">
          {place === 'rig' && <InventoryTile icon="rig" />}
          {title}
        </h3>
        {!items.length && <p class="hint">No programs stored.</p>}
        <ul>
          {items.map(({ id, kind }) => (
            <li key={id} data-inventory-key={`program:${id}`} tabIndex={-1}>
              <span class="gear-name">
                <InventoryTile icon={kind} />
                <span>
                  {name(id)} <small>{kind}</small>
                </span>
              </span>
              {available &&
                (place === 'stick' ? (
                  <span class="program-actions">
                    <button
                      type="button"
                      disabled={!deck || used >= deck.memory}
                      aria-label={`Reload ${name(id)}${world.crawl ? ` in ${RELOAD_MINUTES} minutes` : ''}`}
                      onClick={() => move(id, 'deck')}
                    >
                      Reload{world.crawl && ` · ${RELOAD_MINUTES} min`}
                    </button>
                    {!world.crawl && (
                      <button
                        type="button"
                        aria-label={`Return ${name(id)} to rig`}
                        onClick={() => move(id, 'rig')}
                      >
                        To rig
                      </button>
                    )}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={o.onStick.length >= slots}
                    aria-label={`Offload ${name(id)}`}
                    onClick={() => move(id, 'stick')}
                  >
                    Offload
                  </button>
                ))}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <section class="deck-storage" aria-label="Program storage">
      <div class="storage-summary">
        {deck && <Capacity device="deck" used={used} total={deck.memory} />}
        {slots > 0 && <Capacity device="stick" used={o.onStick.length} total={slots} />}
      </div>
      {files > 0 && (
        <p class="hint">
          Paydata takes up {files} {files === 1 ? 'slot' : 'slots'}.
        </p>
      )}
      {blocked ? (
        <p class="hint">{blocked}</p>
      ) : !slots ? (
        <p class="hint">Buy a memory stick at a trade post to offload programs in a site.</p>
      ) : o.onStick.length >= slots ? (
        <p class="hint">Memory stick full. Free a slot before offloading.</p>
      ) : (
        deck &&
        used >= deck.memory && (
          <p class="hint">Deck full. Offload a program for each file you need to copy.</p>
        )
      )}
      <div class="program-groups">
        {deck && list('deck', 'Loaded on ' + deck.name)}
        {(slots > 0 || groups.rig.length > 0) && (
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
}: {
  device: 'deck' | 'stick';
  used: number;
  total: number;
}) {
  const free = Math.max(0, total - used);
  return (
    <div class={`capacity ${device}`}>
      <InventoryTile icon={device} />
      <div>
        <span>
          {device === 'deck' ? 'Deck memory' : 'Memory stick storage'} {used}/{total}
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
