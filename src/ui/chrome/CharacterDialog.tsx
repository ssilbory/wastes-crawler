import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { hasLevelChoices, levelProgress } from '../../render/level-progress.ts';
import {
  cyberRows,
  knownMagic,
  sheetTabs,
  strainText,
  type SheetTab,
} from '../../render/sheet-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import { Tabs, panelProps } from '../tabs.tsx';
import { wastesCtx as ctx } from './data.ts';
import { KeptPanels } from '../KeptPanels.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { OperatorSheet, sheetOf } from './OperatorSheet.tsx';
import { SheetDeck } from './SheetDeck.tsx';
import { SheetGear } from './SheetGear.tsx';
import { SheetGive } from './SheetGive.tsx';
import './character-dialog.css';

/** Runs a world action, then says what went wrong with it, or that it's `done`. */
export type Act = (fn: (w: WastesWorld, rng: Rng) => string | null, done: string) => void;

/** Opens an operator's sheet, at a tab of it. */
export type OpenSheet = (id: string, tab?: SheetTab) => void;

/** An operator's sheet, what they carry, and what's in their head, a tab each. */
export function CharacterDialog(props: {
  character: Operator;
  /** The tab to open on. */
  tab: SheetTab;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  onClose: () => void;
  /** Goes to the crew page, with this operator picked; null away from the rig. */
  onCrew: ((id: string) => void) | null;
}) {
  const { character: o, world, onCrew } = props;
  const [tab, setTab] = useState(props.tab);
  const [notice, setNotice] = useState('');
  const tabs = sheetTabs(ctx, world, o);
  const shown = tabs.some((t) => t.key === tab) ? tab : 'gear';
  const act: Act = (fn, done) =>
    props.play((w, rng) => {
      setNotice(fn(w, rng) ?? done);
      return null;
    });
  const parts = { operator: o, world, act };
  const panels: Record<SheetTab, () => preact.JSX.Element> = {
    sheet: () => (
      <Pages
        label="The sheet"
        foot={
          onCrew && (
            <button
              type="button"
              class={hasLevelChoices(o) ? 'create' : 'secondary'}
              onClick={() => {
                props.onClose();
                onCrew(o.id);
              }}
            >
              {hasLevelChoices(o) ? 'Spend level-up points and picks' : 'View level ups'}
            </button>
          )
        }
      >
        <OperatorSheet view={sheetOf(o)} tabbed>
          <p>{levelProgress(o)}</p>
          {!onCrew && <p class="hint">Return to the rig to manage level ups under Crew and rig.</p>}
        </OperatorSheet>
      </Pages>
    ),
    gear: () => <SheetGear {...parts} />,
    cyber: () => (
      <section class="wastes-panel" aria-label="Cyber">
        <p class="sheet-head">{strainText(ctx, o)}</p>
        <ListDetail
          label="Installed"
          items={cyberRows(ctx, world, o)}
          text={(r) => lines(r.text)}
        />
      </section>
    ),
    deck: () => <SheetDeck {...parts} />,
    magic: () => (
      <section class="wastes-panel" aria-label="Known magic">
        <ListDetail
          label="Spells, arts, and spirits"
          items={knownMagic(ctx, o)}
          text={(r) => lines(r.text)}
          note="Prepare spells, learn arts, and summon under Crew and rig, on the Magic tab."
        />
      </section>
    ),
    give: () => <SheetGive {...parts} />,
  };
  return (
    <Popup
      size="screen"
      class="character-dialog"
      label="Characters"
      title={o.name}
      onClose={props.onClose}
    >
      <Tabs
        id="character"
        label={`About ${o.name}`}
        tabs={tabs}
        selected={shown}
        onSelect={(key) => {
          setTab(key);
          setNotice('');
        }}
        fallback="select"
      />
      <div class="wastes-panel-fill" {...panelProps('character', shown)}>
        <KeptPanels keys={tabs.map((t) => t.key)} shown={shown} panel={(key) => panels[key]()} />
      </div>
      <p class="sheet-notice" role="status">
        {notice}
      </p>
    </Popup>
  );
}
