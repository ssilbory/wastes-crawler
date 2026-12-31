import { useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import { KeptPanels } from '../KeptPanels.tsx';
import { PHONE_ANY, useMedia } from '../media.ts';
import { panelProps, Tabs } from '../tabs.tsx';
import { FormationPanel } from './FormationPanel.tsx';
import { PartyPanel } from './PartyPanel.tsx';

type Part = 'formation' | 'party';

const PARTS: { key: Part; label: string }[] = [
  { key: 'formation', label: 'Formation' },
  { key: 'party', label: 'Party' },
];

/**
 * The marching order on a screen of its own, reached from the map, a dungeon, or a town, with the
 * party beside it, or behind a tab on a phone.
 */
export function FormationScreen(props: {
  world: World;
  backLabel: string;
  onChange: () => void;
  onBack: () => void;
}) {
  const w = props.world;
  const phone = useMedia(PHONE_ANY);
  const [part, setPart] = useState<Part>('formation');
  const panels = {
    formation: () => <FormationPanel world={w} onChange={props.onChange} />,
    party: () => <PartyPanel members={w.members} />,
  };
  return (
    <div class="world formation-screen">
      <div class="world-bar">
        {/* On a phone the tab says it, and the slots need the height. */}
        <h1 class={phone ? 'sr-only' : 'date'}>Formation</h1>
        {phone && (
          <Tabs
            id="formation"
            label="Formation and party"
            tabs={PARTS}
            selected={part}
            onSelect={setPart}
          />
        )}
        <span class="bar-actions">
          <button type="button" class="create" onClick={props.onBack}>
            {props.backLabel}
          </button>
        </span>
      </div>
      {phone ? (
        <div class="sub-screen panel-fill" {...panelProps('formation', part)}>
          <KeptPanels keys={PARTS.map((p) => p.key)} shown={part} panel={(key) => panels[key]()} />
        </div>
      ) : (
        <div class="sub-screen">
          {panels.formation()}
          {panels.party()}
        </div>
      )}
    </div>
  );
}
