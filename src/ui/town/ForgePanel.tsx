import { useState } from 'preact/hooks';
import { findItem } from '../../game/character/items.ts';
import type { Size } from '../../game/character/gear.ts';
import {
  abilitiesFor,
  canForge,
  forgeDifficulty,
  forgeTerms,
  forgeable,
  startForge,
  type ForgeQuality,
} from '../../game/world/forging.ts';
import { fitSizeOf } from '../../game/world/shop.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { daysText } from '../../game/world/wording.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { GearIcon } from '../world/ItemIcon.tsx';
import { Choice, MemberChoice, SizeChoice } from './Choice.tsx';
import { NoOne } from './Keepers.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const items = forgeable(data);
const name = (id: string) => findItem(data, id)?.name ?? id;

/** Forging magic weapons and armor (docs/rules-adaptation.md, Forged magic and Abilities). */
export function ForgePanel(props: { world: World; act: Act }) {
  const w = props.world;
  const smiths = w.members.filter((m) => !m.dead && canForge(data, m));
  const [who, setWho] = useState(smiths[0]?.id ?? '');
  const [item, setItem] = useState(items[0] ?? '');
  const [bonus, setBonus] = useState(1);
  const [ability, setAbility] = useState('');
  const [size, setSize] = useState<Size | null>(null);
  const [make, setMake] = useState<ForgeQuality>('normal');
  const m = smiths.find((x) => x.id === who) ?? smiths[0];
  if (!m) return <NoOne label="Forge">No one in the party has Magic 1 and Craft 1.</NoOne>;
  const fit = abilitiesFor(data, item).some((a) => a.id === ability) ? ability : '';
  const terms = forgeTerms(data, item, bonus, fit || undefined, make);
  const armor = findItem(data, item)?.kind === 'armor';
  const sized: Size = size ?? fitSizeOf(data, m);
  return (
    <TownPages
      label="Forge"
      foot={
        <button
          type="button"
          onClick={() =>
            props.act(() =>
              startForge(
                w,
                data,
                m.id,
                item,
                bonus,
                fit || undefined,
                armor ? sized : undefined,
                make,
              ),
            )
          }
        >
          Start ({crowns(priceHere(w, data, terms.crowns))}, {daysText(terms.days)})
        </button>
      }
    >
      <div class="button-lines">
        <MemberChoice label="Smith" members={smiths} value={m.id} onPick={setWho} />
        <Choice
          label="Item"
          icon={<GearIcon of={item} />}
          value={item}
          options={items.map((id) => ({ value: id, label: name(id) }))}
          onPick={setItem}
        />
        <Choice
          label="Bonus"
          value={String(bonus)}
          options={[1, 2, 3].map((b) => ({ value: String(b), label: `+${b}` }))}
          onPick={(v) => setBonus(Number(v))}
        />
        <Choice
          label="Make"
          value={make}
          options={['normal', 'mastercrafted'].map((q) => ({ value: q, label: q }))}
          onPick={(v) => setMake(v as ForgeQuality)}
        />
        <Choice
          label="Ability"
          value={fit}
          options={[
            { value: '', label: 'none' },
            ...abilitiesFor(data, item).map((a) => ({ value: a.id, label: a.name })),
          ]}
          onPick={setAbility}
        />
        {armor && <SizeChoice value={sized} onPick={setSize} />}
      </div>
      <p class="hint">
        Int/Magic against {forgeDifficulty(data, bonus, fit || undefined)}, +1 with another smith in
        the party. Needs {terms.components.map((x) => `${x.count} ${x.type}`).join(', ')}. A failure
        can be started over at full price or gone on with a flaw.
      </p>
    </TownPages>
  );
}
