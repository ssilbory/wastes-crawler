import { stayToWork, workDay } from '../../game/world/workshop.ts';
import { abandonProject, buyWorkshop, workshopHere } from '../../game/world/crafting.ts';
import { goOnFlawed, restartForge } from '../../game/world/forging.ts';
import { priceHere, townHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { projectText } from '../../render/crafting-view.ts';
import { subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { BrewPanel } from './BrewPanel.tsx';
import { EnchantPanel } from './EnchantPanel.tsx';
import { ForgePanel } from './ForgePanel.tsx';
import { MakePanel } from './MakePanel.tsx';
import { ModsPanel, UpkeepPanel } from './ModsPanel.tsx';
import { ScribePanel } from './ScribePanel.tsx';
import { TabPanels, TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const TABS = subTabs({
  work: 'Under way',
  make: 'Make',
  brew: 'Brew',
  scribe: 'Scribe',
  enchant: 'Enchant',
  forge: 'Forge',
  mods: 'Mods',
  upkeep: 'Upkeep',
});

/** Crafting gear (docs/rules-adaptation.md, Crafting and modifying gear). */
export function WorkshopTab(props: { world: World; act: Act }) {
  return (
    <TabPanels
      id="workshop"
      label="In the workshop"
      tabs={TABS}
      panel={(key) =>
        ({
          work: () => <UnderWay {...props} />,
          make: () => <MakePanel {...props} />,
          brew: () => <BrewPanel {...props} />,
          scribe: () => <ScribePanel {...props} />,
          enchant: () => <EnchantPanel {...props} />,
          forge: () => <ForgePanel {...props} />,
          mods: () => <ModsPanel {...props} />,
          upkeep: () => <UpkeepPanel world={props.world} />,
        })[key]()
      }
    />
  );
}

/** The workshop's rent and price, and the work the party has on hand. */
function UnderWay(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const shop = workshopHere(w, data);
  const rules = data.content.craftingRules.workshop;
  return (
    <TownPages
      label="Under way"
      foot={
        shop && (
          <button type="button" onClick={() => act(() => workDay(w, data))}>
            Work a day and sleep at the inn
          </button>
        )
      }
    >
      <section aria-label="Workshop">
        {!shop && (
          <p class="hint">{townHere(w, data).name} has no workshop; work goes on in a made camp.</p>
        )}
        {shop?.owned && <p>The party owns this workshop.</p>}
        {shop && !shop.owned && (
          <>
            <p>Rent: {crowns(priceHere(w, data, rules.rentPerDay))} a day.</p>
            <div class="button-lines">
              <button type="button" onClick={() => act(() => buyWorkshop(w, data))}>
                Buy the workshop ({crowns(priceHere(w, data, rules.price))})
              </button>
            </div>
          </>
        )}
      </section>
      {w.projects.length === 0 && <p class="hint">Nothing is being made.</p>}
      {w.projects.map((p) => (
        <div key={p.crafter} data-row={p.crafter}>
          <p>{projectText(w, data, p)}</p>
          <div class="button-lines">
            {p.failed && (
              <>
                <button type="button" onClick={() => act(() => restartForge(w, data, p.crafter))}>
                  Start over
                </button>
                <button type="button" onClick={() => act(() => goOnFlawed(w, data, p.crafter))}>
                  Go on with a flaw
                </button>
              </>
            )}
            {shop && !p.staying && !p.failed && w.members.some((x) => x.id === p.crafter) && (
              <button type="button" onClick={() => act(() => stayToWork(w, data, p.crafter))}>
                Stay to finish it
              </button>
            )}
            <button type="button" onClick={() => act(() => abandonProject(w, data, p.crafter))}>
              Give it up
            </button>
          </div>
        </div>
      ))}
    </TownPages>
  );
}
