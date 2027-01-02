import { buyMount, mountSellPrice, sellMount } from '../../game/world/mounts.ts';
import type { World } from '../../game/world/types.ts';
import { mountOffers } from '../../render/town-rows.ts';
import { subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { cue } from '../sound.ts';
import { MountCards } from '../world/MountCards.tsx';
import { TabPanels, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const TABS = subTabs({ buy: 'Buy', mounts: "The party's" });

/** The market's mounts (docs/rules-adaptation.md, Mounts): buy, and sell back. */
export function StableTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  return (
    <TabPanels
      id="stable"
      label="At the stable"
      tabs={TABS}
      panel={(key) =>
        ({
          buy: () => (
            <TownPanel label="Mounts for sale">
              <ListDetail
                label="Mounts"
                items={mountOffers(w, data)}
                text={(i) => lines(i.text)}
                note="Mounts carry gear and help the party slip away, but don't travel faster. They wait at a dungeon's entrance."
                actions={(i) => (
                  <button
                    type="button"
                    onClick={() => act(() => cue(buyMount(w, data, i.key), 'coin'))}
                  >
                    Buy ({crowns(i.price)})
                  </button>
                )}
              />
            </TownPanel>
          ),
          mounts: () => (
            <MountCards
              world={w}
              label="The party's mounts"
              heading={
                <div class="town-panel-head">
                  <h3>The party's mounts</h3>
                </div>
              }
              empty="The party has no animals yet."
              parting={(a, run) => (
                <button
                  type="button"
                  aria-label={`Sell ${a.name} (${crowns(mountSellPrice(w, data, a.type))})`}
                  onClick={() => run(() => sellMount(w, data, a.id))}
                >
                  Sell ({crowns(mountSellPrice(w, data, a.type))})
                </button>
              )}
              // The cards say why something was refused, so the town's own message only clears.
              onChange={() => act(() => ({ ok: true }))}
            />
          ),
        })[key]()
      }
    />
  );
}
