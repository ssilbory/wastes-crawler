import { carriers } from '../../game/world/loads.ts';
import type { World } from '../../game/world/types.ts';
import { subTabs } from '../../render/town-tabs.ts';
import { data } from '../builder/data.ts';
import { NoOne, useBuyer } from './Keepers.tsx';
import { SellLootForm } from './SellLootForm.tsx';
import { ShopBuy } from './ShopBuy.tsx';
import { ShopLoads, ShopPack } from './ShopPack.tsx';
import { TabPanels } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/** The shop: what is in stock, each member's pack, the loot, and what the porters carry. */
export function ShopTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const { buyer: m, pick } = useBuyer(w);
  if (!m) return <NoOne label="Shop">No one living can shop.</NoOne>;
  return (
    <TabPanels
      id="shop"
      label="In the shop"
      tabs={subTabs({
        buy: 'Buy',
        pack: 'Pack',
        loot: 'Sell loot',
        loads: carriers(w, data).length > 0 && 'Loads',
      })}
      panel={(key) =>
        ({
          buy: () => <ShopBuy world={w} act={act} buyer={m} who={pick('For')} />,
          pack: () => <ShopPack world={w} act={act} from={m} who={pick('Whose')} />,
          loot: () => <SellLootForm world={w} act={act} />,
          loads: () => <ShopLoads world={w} act={act} to={m} who={pick('Give to')} />,
        })[key]()
      }
    />
  );
}
