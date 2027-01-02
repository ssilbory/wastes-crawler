import { useState } from 'preact/hooks';
import {
  batchesFor,
  brewCost,
  brewDifficulty,
  brewItem,
  canBrew,
  recipeOf,
  startBrew,
} from '../../game/world/brewing.ts';
import { partsText } from '../../game/world/components.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { daysText } from '../../game/world/wording.ts';
import { brewText } from '../../render/brew-view.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { GearIcon } from '../world/ItemIcon.tsx';
import { Choice, MemberChoice } from './Choice.tsx';
import { NoOne } from './Keepers.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const alchemy = data.content.alchemy;

/** Brewing potions (docs/rules-adaptation.md, Potions: Brewing). */
export function BrewPanel(props: { world: World; act: Act }) {
  const w = props.world;
  const brewers = w.members.filter((m) => !m.dead && canBrew(data, m));
  const [who, setWho] = useState('');
  const [item, setItem] = useState(alchemy.recipes[0]?.item ?? '');
  const [doses, setDoses] = useState(1);
  const m = brewers.find((x) => x.id === who) ?? brewers[0];
  if (!m) return <NoOne label="Brew">No one in the party has the Alchemy skill.</NoOne>;
  return (
    <TownPages
      label="Brew"
      foot={
        <button
          type="button"
          onClick={() => props.act(() => startBrew(w, data, m.id, item, doses))}
        >
          Start ({crowns(priceHere(w, data, brewCost(data, item)))}, {daysText(alchemy.brewDays)})
        </button>
      }
    >
      <div class="button-lines">
        <MemberChoice label="Brewer" members={brewers} value={m.id} onPick={setWho} />
        <Choice
          label="Brew"
          icon={<GearIcon of={item} />}
          value={item}
          options={alchemy.recipes.map((r) => ({
            value: r.item,
            label: brewItem(data, r.item).name,
          }))}
          onPick={(next) => {
            setItem(next);
            // A batch the new recipe can't make falls back to one dose.
            if (!batchesFor(data, next).some((b) => b.doses === doses)) setDoses(1);
          }}
        />
        <Choice
          label="Batch"
          value={String(doses)}
          options={batchesFor(data, item).map((b) => ({
            value: String(b.doses),
            label: `${b.doses} ${b.doses === 1 ? 'dose' : 'doses'}`,
          }))}
          onPick={(v) => setDoses(Number(v))}
        />
      </div>
      {/* What the chosen brew does, before the party pays for it. */}
      {brewText(data, item) && (
        <p class="brew-text" aria-live="polite">
          <strong>{brewItem(data, item).name}:</strong> {brewText(data, item)}
        </p>
      )}
      <p class="hint">
        Int/Alchemy against {brewDifficulty(data, item, doses)}, +1 with another brewer in the
        party; a failed brew is lost. Takes an {alchemy.kit.name} and{' '}
        {partsText(recipeOf(data, item).components)}. Start here to buy reagents. On the road,
        choose Plan → Camp → Brew with the kit.
      </p>
    </TownPages>
  );
}
