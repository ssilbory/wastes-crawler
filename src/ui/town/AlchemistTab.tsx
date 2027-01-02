import { useState } from 'preact/hooks';
import {
  alchemistHere,
  alchemistState,
  buyPotion,
  collectBrew,
  orderBrew,
  visitAlchemist,
} from '../../game/world/alchemists.ts';
import type { World } from '../../game/world/types.ts';
import { daysText } from '../../game/world/wording.ts';
import { brewOffers, brewOrderRows, potionStock } from '../../render/keeper-rows.ts';
import { ordersTab, subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { GearIcon } from '../world/ItemIcon.tsx';
import { CallOn, NoOne, Ordered, useBuyer } from './Keepers.tsx';
import { TabPanels, TownPages, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const DOSES = [1, 2, 3, 4];

/** The town's alchemist (docs/rules-adaptation.md, Potions: Alchemists). */
export function AlchemistTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const a = alchemistHere(w, data);
  const { buyer: m, pick } = useBuyer(w);
  const [doses, setDoses] = useState(1);
  if (!a) return <NoOne label="Alchemist">No alchemist works here.</NoOne>;
  const st = alchemistState(w, data, a);
  if (!st || !m) return <CallOn keeper={a} onCall={() => act(() => visitAlchemist(w, data))} />;
  const orders = brewOrderRows(w, data, a);
  return (
    <TabPanels
      id="alchemist"
      label="At the alchemist's"
      tabs={[
        ...subTabs({ sale: 'For sale', order: 'To order', about: 'About' }),
        ...ordersTab(orders),
      ]}
      panel={(key) =>
        ({
          sale: () => (
            <TownPanel label="Potions for sale" head={pick('For')}>
              <ListDetail
                label="Potions"
                items={potionStock(w, data, a)}
                empty="Nothing ready-made this month."
                row={(i) => (
                  <>
                    <GearIcon of={i.key} /> {i.line}
                  </>
                )}
                text={(i) => lines([i.text])}
                actions={(i) => (
                  <button type="button" onClick={() => act(() => buyPotion(w, data, i.key, m.id))}>
                    Buy ({crowns(i.price)})
                  </button>
                )}
              />
            </TownPanel>
          ),
          order: () => (
            <TownPanel
              label="Brew to order"
              head={
                <label>
                  <span>Doses</span>
                  <select value={doses} onChange={(e) => setDoses(Number(e.currentTarget.value))}>
                    {DOSES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              }
            >
              <ListDetail
                label="Brews"
                items={brewOffers(w, data, a, doses)}
                row={(i) => (
                  <>
                    <GearIcon of={i.key} /> {i.line}
                  </>
                )}
                text={(i) => lines([i.text])}
                note={`Ready in ${daysText(data.content.alchemy.brewDays)}, to collect here.`}
                actions={(i) => (
                  <button type="button" onClick={() => act(() => orderBrew(w, data, i.key, doses))}>
                    Order {doses > 1 && `${doses} `}({crowns(i.price)})
                  </button>
                )}
              />
            </TownPanel>
          ),
          about: () => (
            <TownPages label={a.name}>
              <p>{a.text}</p>
              <p>Alchemy-{a.alchemy}</p>
            </TownPages>
          ),
          orders: () => (
            <Ordered
              orders={orders}
              buyer={m}
              head={pick('For')}
              icon={(o) => <GearIcon of={o.item} />}
              onCollect={(i) => act(() => collectBrew(w, data, i, m.id))}
            />
          ),
        })[key]()
      }
    />
  );
}
