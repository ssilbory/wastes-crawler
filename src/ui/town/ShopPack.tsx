import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ItemLocation } from '../../data/schemas/index.ts';
import { takeFrom } from '../../game/world/loads.ts';
import { sell, setLocation } from '../../game/world/shop.ts';
import type { Member, World } from '../../game/world/types.ts';
import { toTenths } from '../../rules/economy.ts';
import { loadRows, packRows, type PackRow } from '../../render/shop-rows.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { ListDetail } from '../ListDetail.tsx';
import { GearIcon } from '../world/ItemIcon.tsx';
import { GiveSelect } from './GiveSelect.tsx';
import { HowMany, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const LOCATIONS: ItemLocation[] = ['worn', 'readied', 'stowed'];

/** A member's pack: where each line is carried, its sale, and who else could have it. */
export function ShopPack(props: { world: World; act: Act; from: Member; who: ComponentChildren }) {
  const { world: w, act, from: m } = props;
  const [count, setCount] = useState({ of: '', n: 1 });
  // A changed line starts its count, its question and its gift afresh.
  const line = (i: PackRow) => `${i.key} ${i.entry.quantity} ${i.entry.location}`;
  const many = (i: PackRow) =>
    Math.min(Math.max(1, count.of === line(i) ? count.n : 1), i.entry.quantity);
  return (
    <TownPanel label={`${m.character.name}'s pack`} head={props.who}>
      <ListDetail
        label="Carried"
        items={packRows(w, data, m)}
        empty="Nothing carried."
        row={(i) => (
          <>
            <GearIcon of={i.entry} /> {i.line}
          </>
        )}
        text={(i) => (
          <>
            <p>{i.text}</p>
            <div class="button-lines">
              <label>
                Carried{' '}
                <select
                  aria-label={`Where ${i.entry.id} is carried`}
                  value={i.entry.location}
                  onChange={(e) => {
                    const to = e.currentTarget.value as ItemLocation;
                    act(() => setLocation(w, data, m.id, i.index, to));
                  }}
                >
                  {LOCATIONS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              {i.entry.quantity > 1 && (
                <HowMany
                  label={`How many ${i.entry.id} to sell`}
                  max={i.entry.quantity}
                  value={count.of === line(i) ? count.n : 1}
                  onPick={(n) => setCount({ of: line(i), n })}
                />
              )}
              <GiveSelect
                key={line(i)}
                world={w}
                from={m}
                entry={i.entry}
                index={i.index}
                act={act}
              />
            </div>
          </>
        )}
        actions={(i) => (
          <ConfirmButton
            key={line(i)}
            // Gear in use asks first, so a slip doesn't sell the armor off a back.
            ask={i.entry.location !== 'stowed'}
            confirm="Sell for good"
            onConfirm={() => act(() => sell(w, data, m.id, i.index, many(i)))}
          >
            Sell{many(i) > 1 ? ` ${many(i)}` : ''} ({crowns(toTenths(i.each * many(i)))})
          </ConfirmButton>
        )}
      />
    </TownPanel>
  );
}

/** What the porters, pack beasts and mounts carry, to be handed back. */
export function ShopLoads(props: { world: World; act: Act; to: Member; who: ComponentChildren }) {
  const { world: w, act, to } = props;
  return (
    <TownPanel label="Loads" head={props.who}>
      <ListDetail
        label="Carried for the party"
        items={loadRows(w, data)}
        row={(i) => (
          <>
            {i.item && <GearIcon of={i.item.entry} />} {i.line}
          </>
        )}
        text={(i) => (
          <>
            <p>
              {i.holder.name}'s load ({i.holder.load})
            </p>
            {i.item ? <p>{i.item.text}</p> : <p class="hint">Nothing yet.</p>}
          </>
        )}
        actions={({ item, name, holder }) =>
          item && (
            <button
              type="button"
              onClick={() =>
                act(
                  () => takeFrom(w, data, holder.id, item.index, to.id),
                  () => `${to.character.name} takes ${name} from ${holder.name}.`,
                )
              }
            >
              Give to {to.character.name}
            </button>
          )
        }
      />
    </TownPanel>
  );
}
