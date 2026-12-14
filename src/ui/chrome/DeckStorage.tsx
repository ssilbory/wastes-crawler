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
  if (!deck && !slots) return null;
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

  return (
    <section class="deck-storage" aria-label="Program storage">
      <h3>{deck ? `Deck memory ${used}/${deck.memory}` : 'No active deck'}</h3>
      {files > 0 && (
        <p class="hint">
          Paydata takes up {files} {files === 1 ? 'slot' : 'slots'}.
        </p>
      )}
      {!slots ? (
        <p class="hint">Buy a memory stick at a trade post to offload programs in a site.</p>
      ) : (
        <>
          <p>
            Memory stick storage {o.onStick.length}/{slots}
          </p>
          {blocked ? (
            <p class="hint">{blocked}</p>
          ) : (
            <>
              {deck && used >= deck.memory && (
                <p class="hint">Deck full. Offload a program for each file you need to copy.</p>
              )}
              <ul>
                {o.programs.map(({ id }) => {
                  const stored = o.onStick.includes(id);
                  const loaded = deck && o.loaded.includes(id);
                  if (world.crawl && !stored && !loaded) return null;
                  return (
                    <li key={id}>
                      <span>
                        {name(id)} · {stored ? 'Stick' : loaded ? 'Deck' : 'Rig'}
                      </span>
                      {stored ? (
                        <>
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
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={o.onStick.length >= slots}
                          aria-label={`Offload ${name(id)}`}
                          onClick={() => move(id, 'stick')}
                        >
                          Offload
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <span role="status">{notice}</span>
            </>
          )}
        </>
      )}
    </section>
  );
}
