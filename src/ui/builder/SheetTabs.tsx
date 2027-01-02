import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Character } from '../../data/schemas/index.ts';
import { characterSheet } from '../../game/character/derived.ts';
import { characterTabs, type CharacterTab } from '../../render/character-tabs.ts';
import { KeptPanels } from '../KeptPanels.tsx';
import { Pages } from '../Pages.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { data } from './data.ts';
import {
  Casting,
  Equipment,
  Foci,
  Forms,
  Numbers,
  Pack,
  SkillList,
  Spells,
  WhoLine,
} from './sheet-parts.tsx';
import './sheet-tabs.css';

/** A character's sheet a tab at a time, each cut into pages. Its parent gives it a height to fill. */
export function SheetTabs(props: {
  character: Character;
  portrait?: ComponentChildren;
  /** What the portrait shows that the rest of the sheet doesn't say. */
  state?: string | undefined;
  /** The name stands over the sheet already. */
  named?: boolean;
  class?: string;
}) {
  const { character: c, portrait, state } = props;
  const [tab, setTab] = useState<CharacterTab>('summary');
  const sheet = characterSheet(c, data);
  const tabs = characterTabs(data, c);
  // A tab the next character lacks gives way to the summary, and comes back with one who has it.
  const shown = tabs.some((t) => t.key === tab) ? tab : 'summary';
  const heading = (
    <>
      {!props.named && <h2>{c.name}</h2>}
      <WhoLine character={c} sheet={sheet} />
      {state && <p class="character-state">{state}</p>}
    </>
  );
  const parts: Record<CharacterTab, () => ComponentChildren> = {
    summary: () => (
      <>
        {portrait ? (
          <div class="character-heading">
            {portrait}
            <div>{heading}</div>
          </div>
        ) : (
          heading
        )}
        <Numbers character={c} sheet={sheet} />
      </>
    ),
    skills: () => (
      <>
        <h3>Skills</h3>
        <SkillList skills={c.skills} />
        <Foci character={c} />
      </>
    ),
    magic: () =>
      sheet.magic && (
        <>
          <Casting character={c} magic={sheet.magic} />
          <Spells character={c} />
        </>
      ),
    forms: () => <Forms character={c} />,
    gear: () => (
      <>
        <Equipment equipment={sheet.equipment} />
        <Pack character={c} />
      </>
    ),
  };
  return (
    <section
      class={`character-tabs ${props.class ?? ''}`.trim()}
      data-testid="character-sheet"
      aria-label="Character sheet"
    >
      <Tabs
        id="character-sheet"
        label={`About ${c.name}`}
        tabs={tabs}
        selected={shown}
        onSelect={setTab}
        fallback="select"
      />
      <div class="panel-fill" {...panelProps('character-sheet', shown)}>
        <KeptPanels
          keys={tabs.map((t) => t.key)}
          shown={shown}
          panel={(key) => (
            <Pages label={tabs.find((t) => t.key === key)?.label ?? ''} of={c.id}>
              {parts[key]()}
            </Pages>
          )}
        />
      </div>
    </section>
  );
}
