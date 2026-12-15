import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Rng } from '../../rules/rng.ts';
import { DeckStorage } from './DeckStorage.tsx';
import { equip } from '../../game/cwn/wastes/inventory.ts';
import { busy } from '../../game/cwn/wastes/sites.ts';
import { inventoryText } from './EndSteps.tsx';
import { CrewTransfers } from './CrewTransfers.tsx';
import { dollars, wastesCtx } from './data.ts';

export function CrewInventory(props: {
  operator: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { operator: o, world } = props;
  const locked = busy(world);
  return (
    <section class="crew-inventory" aria-label="Inventory">
      <h3>Inventory · {dollars(o.cash)}</h3>
      {o.inventory.length === 0 && <p>Empty pack.</p>}
      <ul>
        {o.inventory.map((item, index) => {
          const { kind, id } = item;
          const armor = kind === 'armor' && wastesCtx.data.armor.find((a) => a.id === id);
          const wearable = armor && armor.kind !== 'accessory';
          const active =
            kind === 'armor'
              ? id === o.worn && item.serial === o.wornSerial
              : kind === 'deck' && id === o.deck;
          const label = inventoryText([item]);
          const action =
            kind === 'armor' ? (active ? 'Take off' : 'Wear') : active ? 'Put away' : 'Use deck';
          return (
            <li key={index}>
              <span>
                {label}
                {active && (kind === 'armor' ? ' · Worn' : ' · In use')}
              </span>
              {!locked && (kind === 'deck' || (kind === 'armor' && wearable)) && (
                <button
                  type="button"
                  aria-label={`${action} ${label}`}
                  onClick={() =>
                    props.play((w) =>
                      equip(wastesCtx, w, o.id, kind, active ? null : id, item.serial),
                    )
                  }
                >
                  {action}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <DeckStorage {...props} />
      <CrewTransfers key={o.id} {...props} />
      <p class="hint">
        {locked
          ? 'Change equipment at the rig between encounters.'
          : 'Buy and sell gear at a trade post.'}
      </p>
    </section>
  );
}
