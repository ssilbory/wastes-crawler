import { memoryStick } from '../../data/memory-stick.ts';
import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buy, buySupplies, sell, stockHere, worth } from '../../game/cwn/wastes/market.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { modSuffix } from '../../render/mod-view.ts';
import { dollars } from './data.ts';
import { MagicTrade } from './MagicTrade.tsx';
import { cueDone } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const SUPPLY_LOTS = [100, 500, 2500];

/** A settlement's trade post: the week's shelf, the crew's packs to sell from, and cyber supplies. */
export function TradePanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: (id: string) => void;
}) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<'bullets' | 'scrap'>('scrap');
  const [buyer, setBuyer] = useState(world.crew[0]?.id ?? '');
  const lists = {
    weapon: ctx.data.weapons,
    armor: ctx.data.armor,
    gear: [...ctx.data.gear, memoryStick],
    deck: ctx.data.cyberdecks,
  };
  const name = (kind: keyof typeof lists, id: string) =>
    (lists[kind] as readonly { id: string; name: string }[]).find((x) => x.id === id)?.name ?? id;
  return (
    <section class="sheet" aria-label="Trade post">
      <h2>Trade post</h2>
      <p class="hint">
        Stock changes every {ctx.content.market.restockDays} days. The crew sells at{' '}
        {ctx.content.market.sellPercent}% of list.
      </p>
      <label>
        Pay or take{' '}
        <select
          aria-label="Trade in"
          value={pay}
          onChange={(e) => setPay((e.target as HTMLSelectElement).value as 'bullets' | 'scrap')}
        >
          <option value="scrap">scrap</option>
          <option value="bullets">bullets</option>
        </select>
      </label>{' '}
      <label>
        For{' '}
        <select
          aria-label="Buyer"
          value={buyer}
          onChange={(e) => setBuyer((e.target as HTMLSelectElement).value)}
        >
          {world.crew.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      <h3>On the shelf</h3>
      <ul>
        {stockHere(ctx, world).map((g, i) => (
          <li key={`${g.kind}-${g.id}-${i}`}>
            {g.name} · {dollars(g.price)}{' '}
            <button
              type="button"
              aria-label={`Buy ${g.name}`}
              onClick={() =>
                play((w) => cueDone(buy(ctx, w, g.kind, g.id, buyer, pay as Payment), 'coin'))
              }
            >
              Buy
            </button>
          </li>
        ))}
      </ul>
      <h3>Sell</h3>
      {world.crew.some((o) => o.id === buyer) && (
        <button type="button" onClick={() => props.onCharacter(buyer)}>
          Characters
        </button>
      )}
      <ul>
        {world.crew.flatMap((o) =>
          o.inventory.map((item) => (
            <li key={`${o.id}-${item.kind}-${item.id}-${item.serial ?? ''}`}>
              {o.name}: {name(item.kind, item.id)}
              {item.kind === 'weapon' || item.kind === 'armor'
                ? modSuffix(ctx.data, item.kind, item.mods)
                : ''}{' '}
              ×{item.quantity} · {dollars(worth(ctx, item.kind, item.id))}{' '}
              <button
                type="button"
                aria-label={`Sell ${o.name}'s ${name(item.kind, item.id)}`}
                onClick={() =>
                  play((w) => sell(ctx, w, o.id, item.kind, item.id, pay, item.serial))
                }
              >
                Sell
              </button>
            </li>
          )),
        )}
      </ul>
      <MagicTrade ctx={ctx} world={world} play={play} pay={pay} />
      <h3>Cyber supplies</h3>
      <p class="hint">{dollars(world.stash.supplies)} in the rig.</p>
      <div class="actions">
        {SUPPLY_LOTS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => play((w) => cueDone(buySupplies(ctx, w, n, pay), 'coin'))}
          >
            Buy {dollars(n)} of supplies
          </button>
        ))}
      </div>
    </section>
  );
}
