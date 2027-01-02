import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buyMagic, sellMagic } from '../../game/cwn/wastes/magic-market.ts';
import { buy, buySupplies, sell } from '../../game/cwn/wastes/market.ts';
import { onFoot, present } from '../../game/cwn/wastes/party.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import {
  payText,
  sellLine,
  sellRows,
  shelfRows,
  type SellRow,
  type ShelfRow,
} from '../../render/goods-view.ts';
import { absentNote } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { Tabs, panelProps } from '../tabs.tsx';
import { dollars } from './data.ts';
import { KeptPanels } from '../KeptPanels.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { PaySelect } from './PaySelect.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
type Side = 'buy' | 'sell';

/** A settlement's trade post: the week's shelf, and what the crew could sell. */
export function TradePanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: OpenSheet;
}) {
  const { ctx, world, play } = props;
  const [side, setSide] = useState<Side>('buy');
  const [pay, setPay] = useState<'bullets' | 'scrap'>('scrap');
  const [picked, setBuyer] = useState('');
  const here = present(world);
  const buyer = (here.find((o) => o.id === picked) ?? here[0])?.id ?? '';
  const purchase = ({ buys }: ShelfRow) =>
    play((w) =>
      cueDone(
        'magic' in buys
          ? buyMagic(ctx, w, buys.magic, pay)
          : 'supplies' in buys
            ? buySupplies(ctx, w, buys.supplies, pay)
            : buy(ctx, w, buys.kind, buys.id, buyer, pay),
        'coin',
      ),
    );
  const trade = ({ sells, owner: from }: SellRow) =>
    play((w) =>
      'magic' in sells
        ? sellMagic(ctx, w, sells.magic, pay)
        : sell(ctx, w, from?.id ?? '', sells.kind, sells.id, pay, sells.serial),
    );
  const sheet = (id: string) =>
    id && (
      <button type="button" class="secondary" onClick={() => props.onCharacter(id, 'gear')}>
        Characters
      </button>
    );
  const panels: Record<Side, () => preact.JSX.Element> = {
    buy: () => (
      <ListDetail
        label="On the shelf"
        items={shelfRows(ctx, world).map((g) => ({
          ...g,
          line: `${g.name} · ${dollars(g.price)}`,
        }))}
        note={`Stock changes every ${ctx.content.market.restockDays} days.`}
        text={(g) => (
          <>
            <p>
              {dollars(g.price)}, {payText(ctx, g.price, pay)}
            </p>
            {lines(g.text)}
          </>
        )}
        actions={(g) => (
          <>
            <button type="button" aria-label={`Buy ${g.name}`} onClick={() => purchase(g)}>
              Buy
            </button>
            {sheet(buyer)}
          </>
        )}
      />
    ),
    sell: () => (
      <ListDetail
        label="To sell"
        items={sellRows(ctx, world).map((g) => ({ ...g, line: sellLine(g) }))}
        empty="Nothing to sell."
        note={`The crew sells at ${ctx.content.market.sellPercent}% of list. ${absentNote(world) ?? ''}`}
        text={(g) => (
          <>
            <p>
              {g.owner
                ? `${g.owner.name} has ${g.quantity}`
                : onFoot(world)
                  ? 'Carried'
                  : 'In the rig'}{' '}
              · {dollars(g.price)}
              {g.quantity > 1 ? ' each' : ''}
            </p>
            {lines(g.text)}
          </>
        )}
        actions={(g) => (
          <>
            <button
              type="button"
              aria-label={g.owner ? `Sell ${g.owner.name}'s ${g.name}` : `Sell ${g.name}`}
              onClick={() => trade(g)}
            >
              Sell
            </button>
            {sheet(g.owner?.id ?? buyer)}
          </>
        )}
      />
    ),
  };
  return (
    <section class="panel wastes-panel" aria-label="Trade post">
      <h2 class="sr-only">Trade post</h2>
      <div class="wastes-panel-head">
        <Tabs
          id="trade"
          label="Buy or sell"
          selected={side}
          onSelect={setSide}
          tabs={[
            { key: 'buy', label: 'Buy' },
            { key: 'sell', label: 'Sell' },
          ]}
        />
        <PaySelect
          label={side === 'buy' ? 'Pay in' : 'Take'}
          name="Trade in"
          pays={['scrap', 'bullets']}
          value={pay}
          onChange={setPay}
        />
        {side === 'buy' && (
          <label>
            <span>For</span>
            <select
              aria-label="Buyer"
              value={buyer}
              onChange={(e) => setBuyer(e.currentTarget.value)}
            >
              {here.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div class="wastes-panel-fill" {...panelProps('trade', side)}>
        <KeptPanels keys={['buy', 'sell']} shown={side} panel={(key) => panels[key]()} />
      </div>
    </section>
  );
}
