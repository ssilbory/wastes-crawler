import { useRef, useState } from 'preact/hooks';
import type { RosterEntry } from '../../game/character/roster.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import { crowns, lootText, tradeText } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { PartyButtons, type PartyScreen } from '../world/PartyButtons.tsx';
import { JournalPanel } from '../world/JournalPanel.tsx';
import { raidedText } from '../../render/setting-view.ts';
import { usePinnedEdges } from './pinned-edges.ts';
import { SidePanel } from './SidePanel.tsx';
import { blockadeText, heldText, shutView, stormView } from '../../render/siege-view.ts';
import { storm } from '../../game/world/storm.ts';
import { PartyPanel } from '../world/PartyPanel.tsx';
import { TownSkyline } from './TownSkyline.tsx';
import { QuestsTab } from './QuestsTab.tsx';
import { ServicesTab } from './ServicesTab.tsx';
import { ShopTab } from './ShopTab.tsx';
import { StableTab } from './StableTab.tsx';
import { TavernTab } from './TavernTab.tsx';
import { TrainingTab } from './TrainingTab.tsx';
import { TravelTab } from './TravelTab.tsx';
import { WorkshopTab } from './WorkshopTab.tsx';
import { CraftsmanTab } from './CraftsmanTab.tsx';
import { AlchemistTab } from './AlchemistTab.tsx';
import { ArenaTab } from './ArenaTab.tsx';
import type { BoutStart } from '../../game/world/arena.ts';
import { PopOut } from '../world/PopOut.tsx';
import { ScreenWindows } from '../world/ScreenWindows.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { WizardTab } from './WizardTab.tsx';
import { townHere } from '../../game/world/town-prices.ts';

const TABS = {
  quests: 'Quests',
  services: 'Inn and healer',
  shop: 'Shop',
  stable: 'Stable',
  tavern: 'Tavern',
  training: 'Training',
  workshop: 'Workshop',
  craftsman: 'Craftsman',
  alchemist: 'Alchemist',
  wizard: 'Wizard',
  travel: 'Coaches',
  arena: 'Arena',
} as const;
export type Tab = keyof typeof TABS;

/** Runs a town action and shows its refusal, or a success message when it returns one. */
export type Act = (action: () => TownResult | string) => void;

/** The town hub (docs/rules-adaptation.md, Towns in Phase 6a). */
export function TownScreen(props: {
  world: World;
  roster: RosterEntry[];
  version: number;
  onChange: () => void;
  onLeave: () => void;
  onOpen: (screen: PartyScreen) => void;
  onExport: () => void;
  /** Back to the Overland's start screen. */
  onStart: () => void;
  /** The open tab, kept by the caller so it survives a trip to the party's screens. */
  tab: Tab;
  onTab: (tab: Tab) => void;
  onBout: (start: Extract<BoutStart, { ok: true }>) => void;
}) {
  const w = props.world;
  const town = townHere(w, data);
  // With the party lost (town.ts, wipe), the tavern is the one way on, until someone is recruited.
  const partyless = w.members.length === 0;
  // A held settlement keeps only its shop and inn for the party (Sieges: A held settlement), or in
  // a realm that shuts them, nothing at all (Sam's call: the Wastes).
  const held = heldText(w, data, town.id);
  const shut = shutView(w, data, town.id);
  const stormable = stormView(w, data);
  const open = (t: Tab) =>
    partyless ? t === 'tavern' : !held || (!shut && (t === 'shop' || t === 'services'));
  // Shut out: no tab at all, only the way back out or the storm.
  const shutOut = shut && !partyless;
  const tab = partyless ? 'tavern' : open(props.tab) ? props.tab : 'services';
  const tabs = (Object.keys(TABS) as Tab[]).filter(open);
  const [message, setMessage] = useState<string | null>(null);
  const [page, bar, answer] = [
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLParagraphElement>(null),
  ];
  usePinnedEdges(page, bar, answer);
  const act: Act = (action) => {
    const r = action();
    setMessage(typeof r === 'string' ? r : r.ok ? null : r.reason);
    props.onChange();
  };
  return (
    <div ref={page} class="world town">
      <div ref={bar} class="world-bar">
        <h1 class="date town-title">
          <span>{town.name}</span>
          <TownSkyline town={town} region={w.region} />
        </h1>
        <div class="bar-status">
          <span>Purse: {crowns(w.purse)}</span>
          <span>Loot: {lootText(w.loot)}</span>
          {blockadeText(w, town.id) && <span class="raided">{blockadeText(w, town.id)}</span>}
          {held && <span class="raided">{held}</span>}
          {raidedText(w, town.id) && <span class="raided">{raidedText(w, town.id)}</span>}
          {tradeText(w, data) && <span class="trade">{tradeText(w, data)}</span>}
        </div>
        <span class="bar-actions">
          {/* A phone finds these in the ☰ menu instead (mobile.css). */}
          {!partyless && (
            <span class="bar-party">
              <PartyButtons onOpen={props.onOpen} />
            </span>
          )}
          {!partyless && (
            <button type="button" class="create bar-go" onClick={props.onLeave}>
              Back to the map
            </button>
          )}
        </span>
        {w.members.length > 0 && <PartyPanel members={w.members} strip />}
      </div>
      {partyless && (
        <p class="errors party-lost" role="alert">
          The party is lost. Gather a new one here at the tavern: recruit from the roster, or make
          new characters.
        </p>
      )}
      {!partyless && <SidePanel world={w} act={act} />}
      {stormable && !partyless && !w.encounter && (
        <section class="panel" aria-label="Storm the town">
          <p class="hint">
            The party can drive the holders out alone: next, {stormable.name} ({stormable.fighters}{' '}
            {stormable.fighters === 1 ? 'fighter' : 'fighters'}).
          </p>
          <button type="button" class="create" onClick={() => act(() => storm(w, data))}>
            Storm {stormable.name}
          </button>
        </section>
      )}
      {w.encounter && (
        <PopOut label="To arms">
          <div class="raid-alarm" role="alert">
            <h2>To arms</h2>
            <p>{w.encounter.text}</p>
            <button type="button" class="create" onClick={props.onLeave}>
              To the gates
            </button>
          </div>
        </PopOut>
      )}
      {!shutOut && (
        <Tabs
          id="town"
          class="town-tabs"
          label="Town"
          tabs={tabs.map((t) => ({ key: t, label: TABS[t] }))}
          selected={tab}
          onSelect={(t) => {
            props.onTab(t);
            setMessage(null);
          }}
        />
      )}
      <p ref={answer} class="town-message" aria-live="polite">
        {message}
      </p>
      <div class="world-main">
        <div class="world-left">
          {shutOut ? (
            <p class="hint town-shut">
              The gates are barred against the party. Drive the holders out, or bring down the
              warlord who sent them.
            </p>
          ) : (
            <div class="town-main" {...panelProps('town', tab)}>
              {tab === 'quests' && <QuestsTab world={w} act={act} />}
              {tab === 'services' && <ServicesTab world={w} act={act} held={held !== null} />}
              {tab === 'shop' && <ShopTab world={w} act={act} />}
              {tab === 'stable' && <StableTab world={w} act={act} />}
              {tab === 'tavern' && <TavernTab world={w} roster={props.roster} act={act} />}
              {tab === 'training' && <TrainingTab world={w} act={act} />}
              {tab === 'workshop' && <WorkshopTab world={w} act={act} />}
              {tab === 'craftsman' && <CraftsmanTab world={w} act={act} />}
              {tab === 'alchemist' && <AlchemistTab world={w} act={act} />}
              {tab === 'wizard' && <WizardTab world={w} act={act} />}
              {tab === 'travel' && <TravelTab world={w} act={act} onBoard={props.onLeave} />}
              {tab === 'arena' && <ArenaTab world={w} act={act} onBout={props.onBout} />}
            </div>
          )}
          <JournalPanel world={w} lines={30} />
          {/* The party's panels are windows from the ☰ menu (Sam's call). */}
          <ScreenWindows
            world={w}
            screen="town"
            inTown
            reviving={false}
            onChange={props.onChange}
            onExport={props.onExport}
            onOpen={partyless ? undefined : props.onOpen}
            onStart={props.onStart}
          />
        </div>
      </div>
    </div>
  );
}
