import { useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import { panelProps, Tabs } from '../tabs.tsx';
import { SheetTabs } from '../builder/SheetTabs.tsx';
import { CharacterPortrait, conditionOf } from './CharacterPortrait.tsx';
import { tags } from './PartyPanel.tsx';

/** Each member's full sheet, from the map or a dungeon (Phase 17); their gear is a click away. */
export function CharacterScreen(props: {
  world: World;
  memberId: string | undefined;
  backLabel: string;
  onInventory: (memberId: string) => void;
  onBack: () => void;
}) {
  const w = props.world;
  const [who, setWho] = useState(props.memberId ?? w.members[0]?.id ?? '');
  const m = w.members.find((x) => x.id === who) ?? w.members[0];
  return (
    <div class="world characters">
      <div class="world-bar">
        <Tabs
          id="character-members"
          label="Party members"
          tabs={w.members.map((x) => ({
            key: x.id,
            label: `${x.character.name}${x.dead ? ' (dead)' : ''}`,
          }))}
          selected={m?.id ?? ''}
          onSelect={setWho}
          fallback="select"
        />
        <span class="bar-actions">
          {m && (
            <button type="button" onClick={() => props.onInventory(m.id)}>
              Inventory
            </button>
          )}
          <button type="button" class="create" onClick={props.onBack}>
            {props.backLabel}
          </button>
        </span>
      </div>
      {m && (
        <div class="sub-screen" {...panelProps('character-members', m.id)}>
          <SheetTabs
            class="panel"
            character={m.character}
            portrait={<CharacterPortrait character={m.character} now={conditionOf(m)} />}
            state={m.dead ? 'Dead' : [m.frail && 'Frail', ...tags(m)].filter(Boolean).join(' · ')}
          />
        </div>
      )}
    </div>
  );
}
