import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Rng } from '../../rules/rng.ts';
import { transferBlock, RELOAD_MINUTES, onDeck } from '../../game/cwn/wastes/storage.ts';
import { deckOf, fileSlots } from '../../game/cwn/hacking.ts';
import { programs } from '../../game/cwn/wastes/codesmith.ts';
import { transfer, type Transfer } from '../../game/cwn/wastes/transfers.ts';
import { cwn, wastesCtx } from './data.ts';
import { inventoryText } from './EndSteps.tsx';

const code = programs(wastesCtx);

export function CrewTransfers(props: {
  operator: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { operator: o, world } = props;
  const [choice, setChoice] = useState('');
  const [recipient, setRecipient] = useState('');
  const [notice, setNotice] = useState('');
  const blocked = transferBlock(world, o.id);
  if (world.crew.length < 2) return null;
  if (blocked) return null;

  const key = (item: Transfer) =>
    `${item.kind}:${item.id}${'serial' in item && item.serial ? `:${item.serial}` : ''}`;
  const stacks = new Map<string, Operator['inventory'][number]>();
  for (const item of o.inventory) {
    const count = stacks.get(key(item))?.quantity ?? 0;
    stacks.set(key(item), { ...item, quantity: count + item.quantity });
  }
  const options = [
    ...Array.from(stacks.values(), (item) => ({
      item,
      label: inventoryText([{ ...item, quantity: 1 }]),
    })),
    ...o.programs
      .filter((p) => !world.crawl || onDeck(wastesCtx, o, p.id) || o.onStick.includes(p.id))
      .map((p) => ({
        item: { kind: 'program' as const, id: p.id },
        label: `${code.find((c) => c.id === p.id)?.name ?? p.id} · ${p.kind}`,
        location: o.onStick.includes(p.id) ? 'Stick' : onDeck(wastesCtx, o, p.id) ? 'Deck' : 'Rig',
      })),
  ];
  const picked = options.find(({ item }) => key(item) === choice);
  const item = picked?.item;
  const program = item?.kind === 'program';
  const others = world.crew.filter((x) => x.id !== o.id);
  const target = others.find((x) => x.id === recipient);
  const give = () => {
    if (!picked || !target) return;
    props.play((w, rng) => {
      const error = transfer(wastesCtx, w, rng, o.id, target.id, picked.item);
      setNotice(error ?? `Moved ${picked.label} to ${target.name}.`);
      if (!error) setChoice('');
      return null;
    });
  };
  return (
    <div class="crew-transfer" role="group" aria-label="Crew transfers">
      {options.length > 0 && (
        <>
          <label>
            Give one item or program
            <select
              value={choice}
              onChange={(e) => {
                setChoice(e.currentTarget.value);
                setNotice('');
              }}
            >
              <option value="">Choose gear or a program</option>
              {options.map((option) => (
                <option value={key(option.item)}>
                  {option.label}
                  {'location' in option && ` · ${option.location}`}
                </option>
              ))}
            </select>
          </label>
          {item && (
            <>
              <label>
                {program ? 'Move to active deck' : 'Give to'}
                <select
                  value={recipient}
                  onChange={(e) => {
                    setRecipient(e.currentTarget.value);
                    setNotice('');
                  }}
                >
                  <option value="">Choose a crew member</option>
                  {others.map((x) => {
                    const deck = deckOf(cwn, x);
                    const memory = deck
                      ? `${deck.name} · ${Math.max(0, deck.memory - x.loaded.length - fileSlots(world, x))} free`
                      : 'no active deck';
                    return (
                      <option value={x.id}>
                        {x.name}
                        {program && ` · ${memory}`}
                      </option>
                    );
                  })}
                </select>
              </label>
              {item.kind === 'deck' && item.id === o.deck && item.quantity === 1 && (
                <span class="hint">The deck will be unloaded. {o.name} keeps the programs.</span>
              )}
              {item.kind === 'armor' &&
                item.id === o.worn &&
                item.serial === o.wornSerial &&
                item.quantity === 1 && <span class="hint">{o.name} will take this off.</span>}
              <button type="button" disabled={!target} onClick={give}>
                {program ? 'Move program' : 'Give item'}
                {program &&
                  world.crawl &&
                  o.onStick.includes(item.id) &&
                  ` · ${RELOAD_MINUTES} min`}
              </button>
            </>
          )}
        </>
      )}
      <span role="status">{notice}</span>
    </div>
  );
}
