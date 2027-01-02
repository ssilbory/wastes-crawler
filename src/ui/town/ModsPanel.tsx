import { useState } from 'preact/hooks';
import { componentName } from '../../game/world/components.ts';
import { canMod, craftLevel, modMisfit, startMod, startStrip } from '../../game/world/mods.ts';
import type { TownResult } from '../../game/world/services.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import { crowns } from '../../render/town-view.ts';
import { artisanLines, modLines, upkeepLines, type ModLine } from '../../render/workshop-rows.ts';
import { data } from '../builder/data.ts';
import { ComponentIcon, GearIcon } from '../world/ItemIcon.tsx';
import { Choice, MemberChoice } from './Choice.tsx';
import { NoOne } from './Keepers.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const mods = data.content.mods;

/** Building and stripping mods. */
export function ModsPanel(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const modders = w.members.filter((m) => !m.dead && canMod(m));
  const gear = modLines(w, data);
  const [who, setWho] = useState('');
  const [target, setTarget] = useState('');
  const [modId, setModId] = useState('');
  const crafter = modders.find((x) => x.id === who) ?? modders[0];
  const line = gear.find((l) => l.key === target) ?? gear[0];
  const mod = mods.find((x) => x.id === modId) ?? (mods[0] as (typeof mods)[number]);
  if (!crafter || !line) return <NoOne label="Mods">No one in the party can build mods.</NoOne>;
  const misfit = modMisfit(data, line.entry, mod);
  /** Does the work and stays with the line, which the work marks as its own. */
  const work = (begin: () => TownResult) => {
    act(begin);
    const same = (l: ModLine) => l.owner.id === line.owner.id && l.index === line.index;
    setTarget(modLines(w, data).find(same)?.key ?? '');
  };
  const build = (pay?: 'crowns') =>
    work(() => startMod(w, data, crafter.id, line.owner.id, line.index, mod.id, pay));
  const has = line.entry.mods?.some((x) => x.id === mod.id);
  return (
    <TownPages
      label="Mods"
      foot={
        has ? (
          <button
            type="button"
            data-row={line.key}
            onClick={() =>
              work(() => startStrip(w, data, crafter.id, line.owner.id, line.index, mod.id))
            }
          >
            Strip {mod.name}
          </button>
        ) : (
          <button
            type="button"
            data-row={line.key}
            disabled={misfit !== null}
            onClick={() => build()}
          >
            Build {mod.name}
          </button>
        )
      }
    >
      <div class="button-lines">
        <MemberChoice
          label="Crafter"
          members={modders}
          value={crafter.id}
          text={(m) => `${m.character.name} (Craft-${craftLevel(m)})`}
          onPick={setWho}
        />
        <Choice
          label="Item"
          icon={<GearIcon of={line.entry} />}
          value={line.key}
          options={gear.map((l) => ({ value: l.key, label: l.line }))}
          onPick={setTarget}
        />
        <Choice
          label="Mod"
          value={mod.id}
          options={mods.map((x) => ({ value: x.id, label: `${x.name} (Craft-${x.minCraft})` }))}
          onPick={setModId}
        />
      </div>
      {misfit && !has && <p class="hint">{misfit}</p>}
      <p class="hint">
        {mod.text} Costs {mod.loot.count} loot dice of d{mod.loot.sides} or larger
        {mod.components.map((c) => `, ${c.count} ${c.type}`).join('')}. Dice short are paid in
        crowns, {mod.loot.sides} each.
      </p>
      {!has && (
        <div class="button-lines" data-row={line.key}>
          <button type="button" disabled={misfit !== null} onClick={() => build('crowns')}>
            Build {mod.name}, dice in crowns (
            {crowns(priceHere(w, data, mod.loot.count * mod.loot.sides))})
          </button>
        </div>
      )}
    </TownPages>
  );
}

/** The components carried, and who keeps the mods working. */
export function UpkeepPanel(props: { world: World }) {
  const w = props.world;
  const stash = Object.entries(w.components);
  return (
    <TownPages label="Upkeep">
      <section aria-label="Components">
        <h3>Components</h3>
        {stash.length === 0 && <p class="hint">None carried.</p>}
        <ul>
          {stash.map(([id, n]) => (
            <li key={id}>
              <ComponentIcon id={id} /> {componentName(data, id)} ×{n}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Maintenance">
        <h3>Maintenance</h3>
        <p class="hint">
          Each night, wherever the party is, artisans keep up mods and jury-rigged gear.
        </p>
        <ul>
          {artisanLines(w, data).map((line) => (
            <li key={line}>{line}</li>
          ))}
          {upkeepLines(w, data).map(({ line, entry }, i) => (
            <li key={`${i} ${line}`}>
              <GearIcon of={entry} /> {line}
            </li>
          ))}
        </ul>
      </section>
    </TownPages>
  );
}
