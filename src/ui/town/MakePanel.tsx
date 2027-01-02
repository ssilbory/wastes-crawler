import { useState } from 'preact/hooks';
import type { Size } from '../../game/character/gear.ts';
import {
  buildDays,
  canCraft,
  craftable,
  daysText,
  juryDice,
  partsListed,
  startProject,
  tiersFor,
  type Tier,
} from '../../game/world/crafting.ts';
import { fitSizeOf } from '../../game/world/shop.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { GearIcon } from '../world/ItemIcon.tsx';
import { Choice, MemberChoice, SizeChoice } from './Choice.tsx';
import { NoOne } from './Keepers.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const items = craftable(data);
const TIERS: Tier[] = ['jury-rigged', 'normal', 'mastercrafted'];

/** Making plain gear (docs/rules-adaptation.md, Crafting and modifying gear). */
export function MakePanel(props: { world: World; act: Act }) {
  const w = props.world;
  const crafters = w.members.filter((m) => !m.dead && canCraft(m));
  const [who, setWho] = useState('');
  const [itemId, setItemId] = useState('');
  const [tier, setTier] = useState<Tier>('normal');
  const [size, setSize] = useState<Size | null>(null);
  const m = crafters.find((x) => x.id === who) ?? crafters[0];
  const item = items.find((i) => i.id === itemId) ?? items[0];
  if (!m || !item) return <NoOne label="Make">No one in the party has the Craft skill.</NoOne>;
  const tiers = tiersFor(item);
  const t = tiers.includes(tier) ? tier : 'normal';
  const armor = item.kind === 'armor';
  const sized: Size = size ?? fitSizeOf(data, m);
  const dice = t === 'jury-rigged' ? juryDice(data, item) : null;
  return (
    <TownPages
      label="Make"
      foot={
        <button
          type="button"
          onClick={() =>
            props.act(() => startProject(w, data, m.id, item.id, t, armor ? sized : undefined))
          }
        >
          Start (
          {dice
            ? `${dice.count}d${dice.sides} loot dice`
            : crowns(priceHere(w, data, partsListed(data, item, t)))}
          , {daysText(buildDays(data, item, t))})
        </button>
      }
    >
      <div class="button-lines">
        <MemberChoice
          label="Crafter"
          members={crafters}
          value={m.id}
          onPick={(id) => {
            setWho(id);
            setSize(null);
          }}
        />
        <Choice
          label="Make"
          icon={<GearIcon of={item.id} />}
          value={item.id}
          options={items.map((i) => ({ value: i.id, label: i.name }))}
          onPick={setItemId}
        />
        <Choice
          label="Quality"
          value={t}
          options={TIERS.filter((x) => tiers.includes(x)).map((x) => ({ value: x, label: x }))}
          onPick={(v) => setTier(v as Tier)}
        />
        {armor && <SizeChoice value={sized} onPick={setSize} />}
      </div>
    </TownPages>
  );
}
