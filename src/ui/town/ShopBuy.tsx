import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Size } from '../../game/character/gear.ts';
import { buy, fitSizeOf } from '../../game/world/shop.ts';
import type { Member, World } from '../../game/world/types.ts';
import { toTenths } from '../../rules/economy.ts';
import { KINDS, stockRows, type Kind, type StockRow } from '../../render/shop-rows.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { ListDetail } from '../ListDetail.tsx';
import { cue } from '../sound.ts';
import { GearIcon } from '../world/ItemIcon.tsx';
import { HowMany, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/** What the shop has in stock, by kind, and the picked item's numbers, price and Buy. */
export function ShopBuy(props: { world: World; act: Act; buyer: Member; who: ComponentChildren }) {
  const { world: w, act, buyer: m } = props;
  const [kind, setKind] = useState<Kind | ''>('');
  // For whom a size was picked: another buyer starts at their own.
  const [size, setSize] = useState<{ of: string; size: Size } | null>(null);
  const [count, setCount] = useState({ of: '', n: 1 });
  const stock = stockRows(w, data);
  const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => stock.some((i) => i.kind === k));
  // A kind may have just sold out.
  const only = kinds.find((k) => k === kind) ?? '';
  const fit: Size = size?.of === m.id ? size.size : fitSizeOf(data, m);
  const many = (i: StockRow) => (count.of === i.key ? count.n : 1);
  const purchase = (i: StockRow) => {
    const before = w.purse;
    act(
      () => cue(buy(w, data, m.id, i.key, i.kind === 'armor' ? fit : undefined, many(i)), 'coin'),
      () => {
        const n = many(i) > 1 ? ` ×${many(i)}` : '';
        return `${m.character.name} buys ${i.name}${n} for ${crowns(toTenths(before - w.purse))}.`;
      },
    );
  };
  return (
    <TownPanel
      label="Buy"
      head={
        <>
          {props.who}
          <label>
            <span>Show</span>
            <select value={only} onChange={(e) => setKind(e.currentTarget.value as Kind | '')}>
              <option value="">Everything</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KINDS[k]}
                </option>
              ))}
            </select>
          </label>
        </>
      }
    >
      <ListDetail
        label="In stock"
        items={stock.filter((i) => !only || i.kind === only)}
        empty="Nothing in stock."
        row={(i) => (
          <>
            <GearIcon of={i.key} /> {i.line}
          </>
        )}
        text={(i) => (
          <>
            <p>{[`${crowns(i.price)}${many(i) > 1 ? ' each' : ''}`, i.text].join(' · ')}</p>
            <div class="button-lines">
              {i.kind === 'armor' && (
                <label>
                  Size{' '}
                  <select
                    value={fit}
                    onChange={(e) => setSize({ of: m.id, size: e.currentTarget.value as Size })}
                  >
                    <option value="standard">standard</option>
                    <option value="small">small</option>
                  </select>
                </label>
              )}
              <HowMany value={many(i)} onPick={(n) => setCount({ of: i.key, n })} />
            </div>
          </>
        )}
        actions={(i) => (
          <button type="button" onClick={() => purchase(i)}>
            Buy
          </button>
        )}
        note="Light and crafting gear is always in. The rest changes when the town's prices reset and can sell out."
      />
    </TownPanel>
  );
}
