import type { RosterEntry } from '../../game/character/roster.ts';
import { hire } from '../../game/world/hire.ts';
import { MAX_PCS } from '../../game/world/new-world.ts';
import { MAX_NPCS } from '../../game/world/npcs.ts';
import { buyRouteMap, routeMapListed, routeMapRefusal } from '../../game/world/route-maps.ts';
import { buyRumor, rumorListed, rumorsLeft } from '../../game/world/rumors.ts';
import { hireBlocked, payDeadShare, refuseDeadShare } from '../../game/world/shares.ts';
import { bench, catchUpXp, recruit, rejoin } from '../../game/world/tavern.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { hirelingRows, newcomerRows, personRows } from '../../render/people-rows.ts';
import { tavernTabs } from '../../render/town-tabs.ts';
import { levelLine } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { TabPanels, TownPages, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

interface TavernProps {
  world: World;
  roster: RosterEntry[];
  act: Act;
}

/** Who travels with the party: up to six PCs, the rest waiting at any tavern. */
export function TavernTab(props: TavernProps) {
  const { world: w, act } = props;
  return (
    <TabPanels
      id="tavern"
      label="At the tavern"
      tabs={tavernTabs(w)}
      panel={(key) =>
        ({
          party: () => (
            <TownPanel
              label="Party"
              head={
                <p>
                  In the party ({w.members.length}/{MAX_PCS}); at the tavern ({w.benched.length})
                </p>
              }
            >
              <ListDetail
                label="The party and who waits at the tavern"
                items={personRows(w, data)}
                text={(i) => lines([i.text])}
                actions={(i) =>
                  i.here ? (
                    <button type="button" onClick={() => act(() => bench(w, data, i.key))}>
                      Leave at the tavern
                    </button>
                  ) : (
                    <button type="button" onClick={() => act(() => rejoin(w, data, i.key))}>
                      Rejoin
                    </button>
                  )
                }
              />
            </TownPanel>
          ),
          faces: () => <NewFaces {...props} />,
          lost: () => (
            <TownPages label="Lost">
              <p class="hint">Fallen with their party, and gone for good.</p>
              <p>{w.lost.map((l) => l.name).join(', ')}</p>
            </TownPages>
          ),
          hirelings: () => <Hirelings world={w} act={act} />,
          rumors: () => <Rumors world={w} act={act} />,
        })[key]()
      }
    />
  );
}

function NewFaces({ world: w, roster, act }: TavernProps) {
  const joining = `${
    w.members.length + w.benched.length === 0
      ? 'Roster characters join as they were made'
      : `Roster characters new to this world join with ${catchUpXp(w)} XP, the lowest in the world,`
  } and add their crowns to the purse.`;
  return (
    <TownPanel
      label="New faces"
      head={
        // The builder's character list offers the way back (CharactersApp.tsx).
        <button type="button" class="create" onClick={() => (location.hash = '#/builder/new')}>
          Make a new character
        </button>
      }
    >
      <ListDetail
        label="New faces"
        items={newcomerRows(w, roster)}
        empty={`Everyone in the roster is already here. ${joining}`}
        text={(i) => lines([levelLine(data, i.entry.character)])}
        note={joining}
        actions={({ entry: e }) => (
          <button
            type="button"
            onClick={() => act(() => recruit(w, data, e.character, e.defaultAction))}
          >
            Recruit
          </button>
        )}
      />
    </TownPanel>
  );
}

function Hirelings({ world: w, act }: { world: World; act: Act }) {
  const { signingFee, signingRefund } = data.content.npcRules;
  const blocked = hireBlocked(w, data);
  return (
    <TownPanel
      label="Hirelings"
      head={
        <p>
          {w.npcs.length}/{MAX_NPCS} NPC slots
        </p>
      }
    >
      <ListDetail
        label="Hirelings"
        items={hirelingRows(w, data)}
        text={(i) => lines([i.text, i.owed === null && blocked])}
        note={`${signingFee} crowns to sign on (${signingRefund} back if let go alive in a settlement), then a share of the loot won while they travel with the party, paid in the next town. A hireling the party can't pay leaves, and any may quit after a dangerous fight.`}
        actions={({ key, name, owed }) =>
          owed === null ? (
            <button type="button" onClick={() => act(() => hire(w, data, key))}>
              Hire a {name}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => act(() => payDeadShare(w, data, owed))}>
                Pay {name}'s share
              </button>
              <button type="button" onClick={() => act(() => refuseDeadShare(w, data, owed))}>
                Refuse
              </button>
            </>
          )
        }
      />
    </TownPanel>
  );
}

function Rumors({ world: w, act }: { world: World; act: Act }) {
  const routeMapNone = routeMapRefusal(w, data);
  return (
    <TownPages label="Rumors">
      <section aria-label="Rumors">
        <p class="hint">
          Buy the common room a round, and someone will tell of a way down nearby that no one is
          paying to have cleared. The map shows it from then on.
        </p>
        {rumorsLeft(w, data).length === 0 ? (
          <p class="hint">The regulars know of no other ways down around here.</p>
        ) : (
          <div class="button-lines">
            <button type="button" onClick={() => act(() => buyRumor(w, data))}>
              Buy a round for a rumor ({priceHere(w, data, rumorListed(data))} crowns)
            </button>
          </div>
        )}
      </section>
      <section aria-label="Trade routes">
        <h3>Trade routes</h3>
        <p class="hint">
          A carter's map of the roads from here to the next towns, and the land beside them. The map
          shows them from then on.
        </p>
        {routeMapNone ? (
          <p class="hint">{routeMapNone}</p>
        ) : (
          <div class="button-lines">
            <button type="button" onClick={() => act(() => buyRouteMap(w, data))}>
              Buy a trade-route map ({priceHere(w, data, routeMapListed(data))} crowns)
            </button>
          </div>
        )}
      </section>
    </TownPages>
  );
}
