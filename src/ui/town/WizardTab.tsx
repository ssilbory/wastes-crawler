import { useState } from 'preact/hooks';
import type { Wizard, WizardPiece } from '../../data/schemas/index.ts';
import { partsText } from '../../game/world/components.ts';
import { priceHere } from '../../game/world/town-prices.ts';
import type { World } from '../../game/world/types.ts';
import {
  devicesOf,
  maxSpellLevel,
  pieceKind,
  traditionName,
  wizardMisfit,
  wizardSpells,
  wizardTerms,
} from '../../game/world/wizard-wares.ts';
import {
  buyWizardPiece,
  collectWizardPiece,
  orderWizardPiece,
  visitWizard,
  wizardHere,
  wizardState,
} from '../../game/world/wizards.ts';
import { daysText } from '../../game/world/wording.ts';
import { wizardOrderRows, wizardStock } from '../../render/keeper-rows.ts';
import { ordersTab, subTabs } from '../../render/town-tabs.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { CallOn, NoOne, Ordered, useBuyer } from './Keepers.tsx';
import { TabPanels, TownPages, TownPanel } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

const scroll = data.content.scrolls.scroll;

/** A spell picker: the wizard's spells that fit, or none for an optional third. */
function SpellPick(props: {
  label: string;
  value: string;
  spells: { id: string; name: string; level: number }[];
  optional?: boolean;
  onPick: (id: string) => void;
}) {
  return (
    <label>
      {props.label}{' '}
      <select
        value={props.value}
        onChange={(e) => props.onPick((e.target as HTMLSelectElement).value)}
      >
        {props.optional && <option value="">none</option>}
        {props.spells.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.level})
          </option>
        ))}
      </select>
    </label>
  );
}

/** The settlement's wizard (docs/rules-adaptation.md, Potions, scrolls, and magic devices: Wizards). */
export function WizardTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const wz = wizardHere(w, data);
  const { buyer: m, pick } = useBuyer(w);
  if (!wz) return <NoOne label="Wizard">No wizard works here.</NoOne>;
  const st = wizardState(w, data, wz);
  if (!st || !m) return <CallOn keeper={wz} onCall={() => act(() => visitWizard(w, data))} />;
  const orders = wizardOrderRows(w, data, wz);
  return (
    <TabPanels
      id="wizard"
      label="At the wizard's"
      tabs={[
        ...subTabs({ sale: 'For sale', order: 'To order', about: 'About' }),
        ...ordersTab(orders),
      ]}
      panel={(key) =>
        ({
          sale: () => (
            <TownPanel label="Scrolls and devices for sale" head={pick('For')}>
              <ListDetail
                label="Scrolls and devices"
                items={wizardStock(w, data, wz)}
                empty="Nothing ready-made this month."
                text={(i) => lines([i.text])}
                actions={(i) => (
                  <button
                    type="button"
                    onClick={() => act(() => buyWizardPiece(w, data, i.index, m.id))}
                  >
                    Buy ({crowns(i.price)})
                  </button>
                )}
              />
            </TownPanel>
          ),
          order: () => <ToOrder world={w} wizard={wz} act={act} />,
          about: () => (
            <TownPages label={wz.name}>
              <p>{wz.text}</p>
              <p>
                A level {wz.level} {traditionName(wz)} wizard: spells up to level{' '}
                {maxSpellLevel(data, wz)}, of their tradition only.
              </p>
            </TownPages>
          ),
          orders: () => (
            <Ordered
              orders={orders}
              buyer={m}
              head={pick('For')}
              onCollect={(i) => act(() => collectWizardPiece(w, data, i, m.id))}
            />
          ),
        })[key]()
      }
    />
  );
}

/** A scroll or a device to be made, with the spells it holds. */
function ToOrder(props: { world: World; wizard: Wizard; act: Act }) {
  const { world: w, wizard: wz } = props;
  const [item, setItem] = useState(scroll.id);
  const [picks, setPicks] = useState<string[]>(['', '', '']);
  const items = [
    scroll.id,
    ...(['wand', 'staff', 'rod'] as const).flatMap((k) => devicesOf(data, wz, k).map((d) => d.id)),
  ];
  const kind = pieceKind(data, item);
  const spells =
    kind === 'rod' ? [] : wizardSpells(data, wz, kind === 'scroll' ? 'scroll' : 'device');
  // Each picker falls back to the first spell the wizard has; a staff's third is optional.
  const slots = kind === 'rod' ? 0 : kind === 'staff' ? 3 : 1;
  const chosen = Array.from({ length: slots }, (_, i) => {
    const p = picks[i] ?? '';
    if (spells.some((s) => s.id === p)) return p;
    return i === 2 ? '' : (spells[i]?.id ?? '');
  });
  const piece: WizardPiece = { item, spells: chosen.filter((x) => x !== '') };
  const misfit = wizardMisfit(data, wz, piece);
  const terms = misfit ? null : wizardTerms(data, piece);
  const pickAt = (i: number) => (id: string) =>
    setPicks(picks.map((p, j) => (j === i ? id : (chosen[j] ?? p))));
  return (
    <TownPages
      label="Make to order"
      foot={
        terms && (
          <button type="button" onClick={() => props.act(() => orderWizardPiece(w, data, piece))}>
            Order ({crowns(priceHere(w, data, terms.crowns))}, {daysText(terms.days)}
            {terms.components.length > 0 && `, ${partsText(terms.components)}`})
          </button>
        )
      }
    >
      <div class="button-lines">
        <label>
          Item{' '}
          <select value={item} onChange={(e) => setItem(e.currentTarget.value)}>
            {items.map((id) => (
              <option key={id} value={id}>
                {data.content.devices.devices.find((d) => d.id === id)?.name ?? scroll.name}
              </option>
            ))}
          </select>
        </label>
        {chosen.map((id, i) => (
          <SpellPick
            key={i}
            label={slots === 1 ? 'Spell' : `Spell ${i + 1}`}
            value={id}
            spells={spells}
            optional={i === 2}
            onPick={pickAt(i)}
          />
        ))}
      </div>
      {misfit && <p class="hint">{misfit}</p>}
    </TownPages>
  );
}
