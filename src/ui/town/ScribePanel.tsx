import { useState } from 'preact/hooks';
import { partsText } from '../../game/world/components.ts';
import {
  canScribe,
  scribeDifficulty,
  scribesOf,
  scrollCost,
  scrollParts,
  startScroll,
  writingKitName,
} from '../../game/world/scribing.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { daysText } from '../../game/world/wording.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { Choice, MemberChoice } from './Choice.tsx';
import { NoOne } from './Keepers.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/** Writing scrolls (docs/rules-adaptation.md, Potions, scrolls, and magic devices: Scrolls). */
export function ScribePanel(props: { world: World; act: Act }) {
  const w = props.world;
  const scribes = w.members.filter((m) => !m.dead && canScribe(data, m));
  const [who, setWho] = useState('');
  const [spell, setSpell] = useState('');
  const m = scribes.find((x) => x.id === who) ?? scribes[0];
  if (!m) return <NoOne label="Scribe">No one in the party has the Scribing skill.</NoOne>;
  const spells = scribesOf(data, m);
  const s = spells.find((x) => x.id === spell) ?? spells[0];
  return (
    <TownPages
      label="Scribe"
      foot={
        s && (
          <button type="button" onClick={() => props.act(() => startScroll(w, data, m.id, s.id))}>
            Start ({crowns(priceHere(w, data, scrollCost(data, s.id)))},{' '}
            {daysText(data.content.scrolls.days)})
          </button>
        )
      }
    >
      <div class="button-lines">
        <MemberChoice label="Scribe" members={scribes} value={m.id} onPick={setWho} />
        {s && (
          <Choice
            label="Spell"
            value={s.id}
            options={spells.map((x) => ({ value: x.id, label: `${x.name} (level ${x.level})` }))}
            onPick={setSpell}
          />
        )}
      </div>
      {s ? (
        <p class="hint">
          Int/Scribing against {scribeDifficulty(data, s.id)}, +1 with another scribe in the party;
          a failed scroll is lost. Takes a {writingKitName(data)} and{' '}
          {partsText(scrollParts(data, s.id))}.
        </p>
      ) : (
        <p class="hint">{m.character.name} knows no spell that fits on a scroll.</p>
      )}
    </TownPages>
  );
}
