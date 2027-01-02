import { useState } from 'preact/hooks';
import { DEFAULT_PRESETS, type DefaultPreset } from '../../data/schemas/index.ts';
import { PRESET_NAMES } from '../../game/combat/defaults.ts';
import {
  ordersIn,
  TAB_NAMES,
  tabsOf,
  weaponsOf,
  type Order,
  type OrderTab,
} from '../../render/fight-orders.ts';
import { useDoubleClickGuard } from '../double-click.ts';
import { useKeys } from '../keys.ts';
import { PickRow, stepFrom } from '../PickRow.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { CharacterPortrait } from '../world/CharacterPortrait.tsx';
import { KeyHint, NUMBER_KEYS, OrderPages } from './OrderPages.tsx';
import { TargetPicker } from './TargetPicker.tsx';
import type { FightSession } from './use-fight-session.ts';

/** What the fighter does when told to take their default action, or left to auto-resolve. */
export function DefaultSelect(props: {
  preset: DefaultPreset;
  onPreset: (preset: DefaultPreset) => void;
}) {
  return (
    <label class="default-select">
      Default action{' '}
      <select
        value={props.preset}
        onChange={(e) => props.onPreset(e.currentTarget.value as DefaultPreset)}
      >
        {DEFAULT_PRESETS.map((p) => (
          <option key={p} value={p}>
            {PRESET_NAMES[p]}
          </option>
        ))}
      </select>
    </label>
  );
}

function OrderButton(props: { order: Order; index: number; onPick: () => void }) {
  const { order: o, index } = props;
  return (
    <button
      type="button"
      class={`order ${o.command?.group ?? 'attack'}`}
      title={o.command?.label}
      aria-disabled={o.command ? undefined : true}
      aria-keyshortcuts={NUMBER_KEYS[index]}
      onClick={props.onPick}
    >
      <KeyHint index={index} />
      <span class="order-text">
        <span class="order-name">{o.name}</span>
        {o.note && <small class="order-note"> {o.note}</small>}
        {o.cost && <span class="order-cost"> {o.cost}</span>}
      </span>
    </button>
  );
}

/**
 * The acting fighter's orders in tabs by kind, those of one weapon at a time; once one is picked,
 * its targets take their place. The keyboard plays it too: the number keys give the orders shown,
 * Up and Down change the weapon, Left and Right the tab, Backspace goes back, and D takes the
 * default action.
 */
export function OrdersPanel(props: { fight: FightSession; phone: boolean }) {
  const { fight, phone } = props;
  const { orders, current, turn } = fight;
  const actor = fight.actor as NonNullable<FightSession['actor']>;
  const [picked, setPicked] = useState<{ turn: number; tab: OrderTab }>({ turn, tab: 'fight' });
  /** The weapon each fighter has in use, for the whole fight. */
  const [weapons, setWeapons] = useState<Record<string, string>>({});
  // A double click's second press must not give the next fighter an order.
  const guard = useDoubleClickGuard();

  const tabs = tabsOf(orders);
  const first = tabs[0] ?? 'fight';
  // Each turn starts on the Fight tab.
  const tab = picked.turn === turn && tabs.includes(picked.tab) ? picked.tab : first;
  const held = weaponsOf(actor).filter((w) => orders.some((o) => o.weapon === w.key));
  const own = weapons[actor.id];
  const weapon = held.find((w) => w.key === own)?.key ?? held[0]?.key;
  const shown = ordersIn(orders, tab, weapon);
  const pickTab = (to: OrderTab) => setPicked({ turn, tab: to });
  const pickWeapon = (key: string) => setWeapons({ ...weapons, [actor.id]: key });
  const order = ({ key, command: c }: Order) => {
    if (!c) return;
    const only = c.choices[0];
    if (c.choices.length === 1 && only && only.targetId === undefined && only.label === c.label)
      fight.choose(only.action);
    else fight.select(key);
  };
  const weaponBy = (by: number) => () => {
    const to = stepFrom(
      held.map((w) => w.key),
      weapon ?? null,
      by,
    );
    if (to !== undefined) pickWeapon(to);
  };
  const tabBy = (by: number) => () => {
    const to = stepFrom(tabs, tab, by);
    if (to !== undefined) pickTab(to as OrderTab);
  };
  // Names as long as "Conjunction of the Inexorable Step" take a line each.
  const long = tab === 'spells' || tab === 'items';
  const weaponRow = tab === 'fight' && held.length > 1;
  // The picker's keys are here, where they work from the moment it opens.
  useKeys({
    d: fight.useDefault,
    ...(current && { Backspace: () => fight.select(null) }),
    ...(current && fight.preview && { Enter: fight.confirm }),
    ...(!current && weaponRow && { ArrowUp: weaponBy(-1), ArrowDown: weaponBy(1) }),
    ...(!current && tabs.length > 1 && { ArrowLeft: tabBy(-1), ArrowRight: tabBy(1) }),
  });

  return (
    <section class="commands" aria-label="Commands" tabIndex={-1}>
      {!current && (
        <div class="orders-head">
          {actor.character && (
            <CharacterPortrait
              character={actor.character}
              now={{ ...actor, dead: actor.status === 'dead' }}
            />
          )}
          <h3>{actor.name}’s turn</h3>
          <button
            type="button"
            class="default-button"
            aria-keyshortcuts="D"
            onClick={fight.useDefault}
          >
            Default: {PRESET_NAMES[fight.preset]}
          </button>
          {!phone && <DefaultSelect preset={fight.preset} onPreset={fight.setPreset} />}
        </div>
      )}
      <div class="orders-box" data-row={turn} onClickCapture={guard}>
        {current ? (
          <TargetPicker
            key={`${turn}/${current.key}`}
            command={current}
            targets={fight.targets}
            preview={fight.preview}
            noteOf={fight.noteOf}
            sought={fight.sought}
            onPreview={fight.inspect}
            onConfirm={fight.confirm}
            onChoose={fight.choose}
            onBack={() => fight.select(null)}
          />
        ) : (
          <>
            {tabs.length > 1 && (
              <Tabs
                id="fight-orders"
                label="Kinds of order"
                class="orders-tabs"
                tabs={tabs.map((key) => ({ key, label: TAB_NAMES[key] }))}
                selected={tab}
                onSelect={pickTab}
                fallback="select"
              />
            )}
            <div class="orders-panel" {...(tabs.length > 1 ? panelProps('fight-orders', tab) : {})}>
              {weaponRow && (
                <PickRow
                  label="Weapon"
                  of="weapon"
                  items={held}
                  picked={weapon ?? null}
                  onPick={pickWeapon}
                />
              )}
              <OrderPages
                key={`${turn}/${tab}/${weapon}`}
                label={`${TAB_NAMES[tab]} orders`}
                kind={long || shown.some((o) => o.cost) ? 'costly' : 'plain'}
                items={shown}
                keyOf={(o) => o.key}
                onKey={order}
                button={(o, i) => (
                  <OrderButton key={o.key} order={o} index={i} onPick={() => order(o)} />
                )}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
