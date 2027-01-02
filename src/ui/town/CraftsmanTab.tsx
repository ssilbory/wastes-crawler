import type { ComponentChildren } from 'preact';
import type { Craftsman } from '../../data/schemas/index.ts';
import { collect } from '../../game/world/commissions.ts';
import {
  buyComponent,
  buyGoods,
  buyMagic,
  craftsmanHere,
  craftsmanState,
  sellComponent,
  sellLootTo,
  visitCraftsman,
} from '../../game/world/craftsmen.ts';
import type { World } from '../../game/world/types.ts';
import {
  commissionRows,
  partRows,
  smithGoods,
  smithMagic,
  type SmithRow,
} from '../../render/keeper-rows.ts';
import { ordersTab, subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { ComponentIcon } from '../world/ItemIcon.tsx';
import { Commission, PieceIcon } from './Commission.tsx';
import { CallOn, NoOne, Ordered, useBuyer } from './Keepers.tsx';
import { TabPanels, TownPages, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/** The town's craftsman (docs/rules-adaptation.md, Crafting and modifying gear: Craftsmen). */
export function CraftsmanTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const c = craftsmanHere(w, data);
  const { buyer: m, pick } = useBuyer(w);
  if (!c) return <NoOne label="Craftsman">No craftsman works here.</NoOne>;
  const st = craftsmanState(w, data, c);
  if (!st || !m) return <CallOn keeper={c} onCall={() => act(() => visitCraftsman(w, data))} />;
  const jobs = commissionRows(w, data, c);
  return (
    <TabPanels
      id="craftsman"
      label="At the craftsman's"
      tabs={[
        ...subTabs({
          magic: 'Magic',
          plain: 'Plain',
          commission: 'Commission',
          parts: 'Components',
          loot: 'Sell loot',
        }),
        ...ordersTab(jobs),
      ]}
      panel={(key) =>
        ({
          magic: () => (
            <Wares
              label="Magic gear for sale"
              items={smithMagic(w, data, c)}
              empty="Nothing ready-made this month."
              head={pick('For')}
              onBuy={(i) => act(() => buyMagic(w, data, i, m.id))}
            />
          ),
          plain: () => (
            <Wares
              label="Plain work for sale"
              items={smithGoods(w, data, c)}
              empty="No plain work ready this month."
              head={pick('For')}
              onBuy={(i) => act(() => buyGoods(w, data, i, m.id))}
            />
          ),
          commission: () => <Commission world={w} craftsman={c} act={act} />,
          parts: () => <Parts world={w} craftsman={c} act={act} />,
          loot: () => (
            <TownPages
              label={c.name}
              foot={
                <button
                  type="button"
                  disabled={w.loot.length === 0}
                  onClick={() => act(() => sellLootTo(w, data))}
                >
                  Sell loot dice to {c.name}
                </button>
              }
            >
              <p>{c.text}</p>
              <p>
                Craft-{c.craft}. Trade pool this month: {crowns(st.pool)}
              </p>
              {w.loot.length === 0 && <p class="hint">No loot dice to sell.</p>}
            </TownPages>
          ),
          orders: () => (
            <Ordered
              orders={jobs}
              buyer={m}
              head={pick('For')}
              icon={(j) => <PieceIcon piece={j} />}
              onCollect={(i) => act(() => collect(w, data, i, m.id))}
            />
          ),
        })[key]()
      }
    />
  );
}

function Wares(props: {
  label: string;
  items: SmithRow[];
  empty: string;
  head: ComponentChildren;
  onBuy: (index: number) => void;
}) {
  return (
    <TownPanel label={props.label} head={props.head}>
      <ListDetail
        label={props.label}
        items={props.items}
        empty={props.empty}
        row={(i) => (
          <>
            <PieceIcon piece={i.piece} /> {i.line}
          </>
        )}
        text={(i) => lines([i.text])}
        actions={(i) => (
          <button type="button" onClick={() => props.onBuy(i.index)}>
            Buy ({crowns(i.price)})
          </button>
        )}
      />
    </TownPanel>
  );
}

function Parts(props: { world: World; craftsman: Craftsman; act: Act }) {
  const { world: w, craftsman: c, act } = props;
  return (
    <TownPanel
      label="Components trade"
      head={<p>Trade pool: {crowns(craftsmanState(w, data, c)?.pool ?? 0)}</p>}
    >
      <ListDetail
        label="Components"
        items={partRows(w, data, c)}
        row={(i) => (
          <>
            <ComponentIcon id={i.key} /> {i.line}
          </>
        )}
        text={(i) => <p>{i.line}</p>}
        actions={(i) => (
          <>
            <button
              type="button"
              disabled={i.carried === 0}
              onClick={() => act(() => sellComponent(w, data, i.key))}
            >
              Sell ({crowns(i.pays)})
            </button>
            <button
              type="button"
              disabled={i.stock === 0}
              onClick={() => act(() => buyComponent(w, data, i.key))}
            >
              Buy ({crowns(i.asks)})
            </button>
          </>
        )}
      />
    </TownPanel>
  );
}
