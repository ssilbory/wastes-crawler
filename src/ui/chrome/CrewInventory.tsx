import type { Operator, OperatorItem, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Rng } from '../../rules/rng.ts';
import { DeckStorage } from './DeckStorage.tsx';
import { DropProgram } from './DropProgram.tsx';
import { equip } from '../../game/cwn/wastes/inventory.ts';
import { busy } from '../../game/cwn/wastes/sites.ts';
import { inventoryText } from './EndSteps.tsx';
import { CrewTransfers } from './CrewTransfers.tsx';
import { InventoryTile, itemIcon } from './InventoryTile.tsx';
import { dollars, wastesCtx } from './data.ts';
import './crew-inventory.css';

// A keyboard action can move its button to a different list. Follow the item after the redraw.
function followItem(event: MouseEvent) {
  if (event.detail !== 0 || !(event.target instanceof HTMLButtonElement)) return;
  const key = event.target.closest<HTMLElement>('[data-inventory-key]')?.dataset.inventoryKey;
  const inventory = event.currentTarget as HTMLElement;
  if (!key) return;
  requestAnimationFrame(() => {
    const item = inventory.querySelector<HTMLElement>(`[data-inventory-key="${CSS.escape(key)}"]`);
    // Never onto a confirming button, which a held Enter would press.
    const button = item?.querySelector<HTMLElement>('button:enabled:not(.danger)');
    (button ?? item?.querySelector('select') ?? item)?.focus();
  });
}

export function CrewInventory(props: {
  operator: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { operator: o, world } = props;
  const locked = busy(world);
  const isWorn = (i: OperatorItem) =>
    i.kind === 'armor' && i.id === o.worn && i.serial === o.wornSerial;
  const armor = o.inventory.find(isWorn);
  const deck = o.inventory.find((i) => i.kind === 'deck' && i.id === o.deck);
  const pack = o.inventory.flatMap((item) => {
    if (item !== armor && item !== deck) return [item];
    return item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : [];
  });

  function row(item: OperatorItem, active: boolean) {
    const { kind, id, serial } = item;
    const label = inventoryText([item]);
    const spareDeck =
      !active && kind === 'deck' && wastesCtx.data.cyberdecks.find((d) => d.id === id);
    const wearable =
      kind === 'armor' && wastesCtx.data.armor.some((a) => a.id === id && a.kind !== 'accessory');
    const spare = !active && (isWorn(item) || (kind === 'deck' && id === o.deck));
    const action =
      kind === 'armor' ? (active ? 'Take off' : 'Wear') : active ? 'Put away' : 'Use deck';
    return (
      <>
        <span class="gear-name">
          <InventoryTile icon={itemIcon(item)} />
          <span>
            {label}
            {active && (kind === 'armor' ? ' · Worn' : ' · In use')}
            {spareDeck && (
              <small>
                Memory {spareDeck.memory} · CPU {spareDeck.cpu} · Shielding {spareDeck.shielding}
              </small>
            )}
          </span>
        </span>
        {!locked && !spare && (kind === 'deck' || wearable) && (
          <button
            type="button"
            data-inventory-key={[kind, id, serial].filter(Boolean).join(':')}
            aria-label={`${action} ${label}`}
            onClick={() =>
              props.play((w) => equip(wastesCtx, w, o.id, kind, active ? null : id, serial))
            }
          >
            {action}
          </button>
        )}
      </>
    );
  }

  function slot(kind: 'armor' | 'deck', item: OperatorItem | undefined) {
    return (
      <li class={item ? 'equipped' : 'vacant'}>
        {item ? (
          row({ ...item, quantity: 1 }, true)
        ) : (
          <span class="gear-name">
            <InventoryTile icon={kind} />
            {kind === 'armor' ? 'No armor worn' : 'No active deck'}
          </span>
        )}
      </li>
    );
  }

  return (
    <section class="crew-inventory" aria-label="Inventory" onClickCapture={followItem}>
      <h3>Inventory · {dollars(o.cash)}</h3>
      <ul class="equipment-slots" aria-label="Equipment slots">
        {slot('armor', armor)}
        {slot('deck', deck)}
      </ul>
      <h3>Pack</h3>
      {pack.length ? (
        <ul class="pack-items" aria-label="Pack">
          {pack.map((item, index) => (
            <li key={index}>{row(item, false)}</li>
          ))}
        </ul>
      ) : (
        <p>Empty pack.</p>
      )}
      <DeckStorage key={`${o.id}:${o.deck}:${o.programs.length}`} {...props} />
      <DropProgram key={`drop:${o.id}`} {...props} />
      <CrewTransfers key={o.id} {...props} />
      <p class="hint">
        {locked
          ? 'Change equipment at the rig between encounters.'
          : 'Buy and sell gear at a trade post.'}
      </p>
    </section>
  );
}
