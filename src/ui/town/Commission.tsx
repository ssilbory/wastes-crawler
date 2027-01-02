import { useState } from 'preact/hooks';
import type { Craftsman } from '../../data/schemas/index.ts';
import { findItem } from '../../game/character/items.ts';
import { commission } from '../../game/world/commissions.ts';
import { wares } from '../../game/world/craftsmen.ts';
import { abilitiesFor } from '../../game/world/forging.ts';
import { modsFor } from '../../game/world/smith-mods.ts';
import { pieceTerms, type Piece } from '../../game/world/smith-work.ts';
import type { World } from '../../game/world/types.ts';
import { itemIcon } from '../../render/item-view.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { ItemIcon } from '../world/ItemIcon.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const { tiers } = data.content.craftingRules.magic;

/** A weapon or suit of armor to be made by the town's craftsman. */
export function Commission(props: { world: World; craftsman: Craftsman; act: Act }) {
  const { world: w, craftsman: c } = props;
  const [picked, setWeapon] = useState('');
  const [bonus, setBonus] = useState(0);
  const [ability, setAbility] = useState('');
  const [master, setMaster] = useState(false);
  const [mod, setMod] = useState('');
  const all = wares(c);
  const weapon = all.includes(picked) ? picked : (all[0] as string);
  // An ability or mod that doesn't fit the item chosen now falls back to none; only magic gear
  // takes an ability.
  const fit = bonus > 0 && abilitiesFor(data, weapon).some((a) => a.id === ability) ? ability : '';
  const mods = modsFor(data, c, weapon);
  const modFit = mods.some((x) => x.id === mod) ? mod : '';
  const piece: Piece = {
    weapon,
    ...(master ? { quality: 'mastercrafted' as const } : {}),
    ...(modFit ? { mod: modFit } : {}),
    ...(bonus > 0 ? { bonus } : {}),
    ...(fit ? { ability: fit } : {}),
  };
  const terms = pieceTerms(data, piece);
  return (
    <TownPages
      label="Commissions"
      foot={
        <button type="button" onClick={() => props.act(() => commission(w, data, piece))}>
          Commission ({crowns(terms.crowns)}, {terms.days} days
          {terms.components.length > 0 &&
            `, ${terms.components.map((x) => `${x.count} ${x.type}`).join(', ')}`}
          )
        </button>
      }
    >
      <div class="button-lines">
        <label>
          Item <PieceIcon piece={piece} />{' '}
          <select value={weapon} onChange={(e) => setWeapon(e.currentTarget.value)}>
            {all.map((id) => (
              <option key={id} value={id}>
                {findItem(data, id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={master}
            onChange={(e) => setMaster(e.currentTarget.checked)}
          />{' '}
          Mastercrafted
        </label>
        <label>
          Mod{' '}
          <select value={modFit} onChange={(e) => setMod(e.currentTarget.value)}>
            <option value="">none</option>
            {mods.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bonus{' '}
          <select value={String(bonus)} onChange={(e) => setBonus(Number(e.currentTarget.value))}>
            <option value="0">none</option>
            {tiers.map((t) => (
              <option key={t.bonus} value={String(t.bonus)}>
                +{t.bonus}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ability{' '}
          <select
            value={fit}
            disabled={bonus === 0}
            onChange={(e) => setAbility(e.currentTarget.value)}
          >
            <option value="">none</option>
            {abilitiesFor(data, weapon).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </TownPages>
  );
}

/** The picture of a piece as it will be, marks and all. */
export function PieceIcon({
  piece: { weapon, bonus, ability, quality },
}: {
  piece: Partial<Piece> & Pick<Piece, 'weapon'>;
}) {
  return (
    <ItemIcon
      icon={itemIcon(data, weapon)}
      mark={{ quality: quality ?? null, magic: Boolean(bonus) || Boolean(ability) }}
    />
  );
}
