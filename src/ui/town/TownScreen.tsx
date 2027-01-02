import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RosterEntry } from '../../game/character/roster.ts';
import type { BoutStart } from '../../game/world/arena.ts';
import type { TownResult } from '../../game/world/services.ts';
import { townHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { heldText, shutView, siegeDue } from '../../render/siege-view.ts';
import { shownTab, townTabs, type TownTab } from '../../render/town-tabs.ts';
import { data } from '../builder/data.ts';
import { useDoubleClickGuard } from '../double-click.ts';
import { dueTabs } from '../due-tabs.tsx';
import { KeptPanels } from '../KeptPanels.tsx';
import { PHONE_ANY, SMALL_TOWN, useMedia } from '../media.ts';
import { PagedCard } from '../PagedCard.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { JournalButton, JournalStrip, JourneyLog } from '../world/JournalPanel.tsx';
import type { PartyScreen } from '../world/PartyButtons.tsx';
import { ScreenWindows } from '../world/ScreenWindows.tsx';
import { AlchemistTab } from './AlchemistTab.tsx';
import { ArenaTab } from './ArenaTab.tsx';
import { CraftsmanTab } from './CraftsmanTab.tsx';
import { QuestsTab } from './QuestsTab.tsx';
import { ServicesTab } from './ServicesTab.tsx';
import { ShopTab } from './ShopTab.tsx';
import { SiegeTab } from './SiegeTab.tsx';
import { StableTab } from './StableTab.tsx';
import { TavernTab } from './TavernTab.tsx';
import { TownBar, TownFront } from './TownBar.tsx';
import { TrainingTab } from './TrainingTab.tsx';
import { TravelTab } from './TravelTab.tsx';
import { WizardTab } from './WizardTab.tsx';
import { WorkshopTab } from './WorkshopTab.tsx';

/**
 * Runs a town action and shows its refusal, or a message when it has one: why a sale stopped short.
 * `done` says what came of it where the open panel doesn't show it.
 */
export type Act = (action: () => TownResult | string, done?: () => string) => void;

/** Where focus goes when a panel's button goes: its text, or its own tab. */
const PANEL_TOP = '.town-tab .town-panel .pages-box';
const OWN_TAB = '.town-head [role="tab"][tabindex="0"], .town-head select';

const SHUT =
  'The gates are barred against the party. Drive the holders out, or bring down the warlord who sent them.';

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
  tab: TownTab;
  onTab: (tab: TownTab) => void;
  onBout: (start: Extract<BoutStart, { ok: true }>) => void;
}) {
  const w = props.world;
  const town = townHere(w, data);
  const [small, brief] = [useMedia(SMALL_TOWN), useMedia(PHONE_ANY)];
  const partyless = w.members.length === 0;
  const held = heldText(w, data, town.id);
  const shut = shutView(w, data, town.id) ? SHUT : null;
  const tabs = townTabs(
    partyless ? 'lost' : shut ? 'shut' : held ? 'held' : 'open',
    siegeDue(w, data),
    small,
  );
  const tab = shownTab(tabs, props.tab);
  const [message, setMessage] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const guard = useDoubleClickGuard();
  const body = useRef<HTMLDivElement>(null);
  // Read before this render is drawn: what it removes or disables takes the focus with it.
  const focused = body.current?.contains(document.activeElement) ?? false;
  const before = useRef(tab);
  useLayoutEffect(() => {
    const turned = before.current !== tab;
    before.current = tab;
    const on = document.activeElement;
    if (!focused || (on && on !== document.body && !on.matches(':disabled'))) return;
    const tops = turned ? [] : (body.current?.querySelectorAll<HTMLElement>(PANEL_TOP) ?? []);
    // A tab's own panels stay once seen, hidden, and so does a row not opened.
    const next = [...tops].find((el) => !el.closest('[hidden]'));
    (next ?? body.current?.querySelector<HTMLElement>(OWN_TAB))?.focus();
  });
  const act: Act = (action, done) => {
    const last = w.log.at(-1);
    const r = action();
    // Where the log is behind a button, what it says of the action is the answer.
    const logged = brief && w.log.at(-1) !== last ? w.log.at(-1) : null;
    setMessage(
      typeof r === 'string' ? r : r.ok ? (r.note ?? done?.() ?? logged ?? null) : r.reason,
    );
    props.onChange();
  };
  const panel = (key: TownTab) => {
    const panels: Record<TownTab, () => preact.JSX.Element | null> = {
      town: () => <TownFront world={w} town={town} held={held} />,
      siege: () => <SiegeTab world={w} act={act} shut={shut} />,
      quests: () => <QuestsTab world={w} act={act} />,
      services: () => <ServicesTab world={w} act={act} held={held !== null} />,
      shop: () => <ShopTab world={w} act={act} />,
      stable: () => <StableTab world={w} act={act} />,
      tavern: () => <TavernTab world={w} roster={props.roster} act={act} />,
      training: () => <TrainingTab world={w} act={act} />,
      workshop: () => <WorkshopTab world={w} act={act} />,
      craftsman: () => <CraftsmanTab world={w} act={act} />,
      alchemist: () => <AlchemistTab world={w} act={act} />,
      wizard: () => <WizardTab world={w} act={act} />,
      travel: () => <TravelTab world={w} act={act} onBoard={props.onLeave} />,
      arena: () => <ArenaTab world={w} act={act} onBout={props.onBout} />,
    };
    return panels[key]();
  };
  const answer = (
    <p class="town-message" aria-live="polite">
      {message}
    </p>
  );
  return (
    <div class="world town">
      <TownBar
        world={w}
        town={town}
        held={held}
        small={small}
        onOpen={props.onOpen}
        onLeave={props.onLeave}
      />
      {w.encounter && (
        <PagedCard
          class="raid-alarm"
          label="To arms"
          modal={false}
          foot={
            <button type="button" class="create" onClick={props.onLeave}>
              To the gates
            </button>
          }
        >
          <p role="alert">{w.encounter.text}</p>
        </PagedCard>
      )}
      {partyless && (
        <p class="errors" role="alert">
          The party is lost. Gather a new one here at the tavern: recruit from the roster, or make
          new characters.
        </p>
      )}
      <div ref={body} class="town-body">
        <div class="town-head">
          {tab && (
            <Tabs
              id="town"
              label="Town"
              fallback="select"
              tabs={dueTabs(tabs)}
              selected={tab}
              onSelect={(t) => {
                props.onTab(t);
                setMessage(null);
              }}
            />
          )}
        </div>
        {tab ? (
          <div class="town-main" onClickCapture={guard} {...panelProps('town', tab)}>
            <KeptPanels keys={tabs.map((t) => t.key)} shown={tab} panel={panel} class="town-tab" />
          </div>
        ) : (
          <div class="town-main">
            <p class="panel town-shut">{shut}</p>
          </div>
        )}
        <div class="town-foot">
          {brief ? (
            <>
              {answer}
              <JournalButton onOpen={() => setReading(true)} />
            </>
          ) : (
            <JournalStrip world={w} answer={answer} onFull={() => setReading(true)} />
          )}
        </div>
      </div>
      {reading && <JourneyLog world={w} onClose={() => setReading(false)} />}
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
  );
}
