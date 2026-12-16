import { castWhyNot } from '../../game/cwn/combat/casting.ts';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { isUp } from '../../game/cwn/combat/attack.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { dyingOf, type Command, type Weapon } from '../../render/cwn-commands.ts';
import { Select } from '../builder/Field.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { DefaultOrder } from './DefaultOrder.tsx';
import { onPhone, type FightLayout } from './fight-layout.ts';
import { GracedOrders } from './GracedOrders.tsx';
import { canHack, HackOrders } from './HackOrders.tsx';
import { OrderButtons } from './OrderButtons.tsx';
import { PickRow } from './PickRow.tsx';
import { SpellOrders } from './SpellOrders.tsx';
import { SummonOrders } from './SummonOrders.tsx';
import { WandOrders } from './WandOrders.tsx';

/** Who can be aimed at: foes still up and not riding inside something (shoot the vehicle). */
export const targets = (b: Battle) =>
  b.combatants.filter((x) => x.side === 'enemy' && isUp(x) && !x.aboard);

export type OrdersTab = 'combat' | 'move' | 'hack' | 'spells' | 'wands' | 'summons' | 'arts';

/**
 * The tabs an operator has (Sam's ask, 2026-11-29): combat always, then any magic of theirs. A
 * short window gives hacking a tab too, and a phone the moves and the wands.
 */
export function tabsOf(
  b: Battle,
  c: Combatant,
  layout: FightLayout,
): { key: OrdersTab; label: string }[] {
  const hasted = castWhyNot(b, c, { kind: 'hasten', actor: c.id }) === null;
  const phone = onPhone(layout);
  const wands = c.wands.length > 0;
  const all: [boolean, OrdersTab, string][] = [
    [true, 'combat', 'Combat'],
    [phone, 'move', 'Move'],
    [layout !== 'stacked' && canHack(b, c), 'hack', 'Hack'],
    [Boolean(c.mage) || hasted || (wands && !phone), 'spells', 'Spells'],
    [wands && phone, 'wands', 'Wands'],
    [Boolean(c.summon), 'summons', 'Summons'],
    [Boolean(c.graced || c.reflexes), 'arts', 'Arts'],
  ];
  return all.filter(([has]) => has).map(([, key, label]) => ({ key, label }));
}

/**
 * The acting operator's orders: a weapon to pick, then the numbered orders by kind, with hacking,
 * on the Combat tab; spells and wands, summoning, and the Graced's arts each on a tab of their own.
 */
export function BattleOrders(props: {
  battle: Battle;
  actor: Combatant;
  target: Combatant | undefined;
  layout: FightLayout;
  /** Every order open to them, for the default one to search. */
  commands: readonly Command[];
  weapons: readonly Weapon[];
  weapon: string | null;
  onWeapon: (key: string) => void;
  /** The numbered orders with that weapon (ordersFor). */
  orders: readonly Command[];
  onPatient: (id: string) => void;
  /** Their tabs (tabsOf), and the one that shows. */
  tabs: readonly { key: OrdersTab; label: string }[];
  tab: OrdersTab;
  onTab: (t: OrdersTab) => void;
  onTarget: (id: string) => void;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c, layout, tabs, tab, onAct } = props;
  const phone = onPhone(layout);
  const has = (key: OrdersTab) => tabs.some((t) => t.key === key);
  const aims = !phone || tab === 'combat' || tab === 'hack';
  // The weapon in hand first, then whatever else the default can be given with.
  const defaults = c.kind === 'operator' && (
    <DefaultOrder actor={c.id} commands={[...props.orders, ...props.commands]} onAct={onAct} />
  );
  const buttons = (shows: (x: Command) => boolean) => (
    <OrderButtons
      orders={props.orders}
      shows={shows}
      dying={dyingOf(b, c)}
      onPatient={props.onPatient}
      onAct={onAct}
    />
  );
  return (
    <section class="sheet battle-orders" aria-label={`${c.name}'s orders`}>
      <div class={aims ? 'orders-head' : 'orders-head no-aim'}>
        <h2>
          {c.name}: {c.mainUsed ? 'Main spent' : 'Main ready'},{' '}
          {c.moveUsed ? 'Move spent' : 'Move ready'}
          {c.driving ? ' · at the wheel' : ''}
        </h2>
        {aims && (
          <Select
            label="Target"
            value={props.target?.id ?? ''}
            options={targets(b).map((f) => ({ value: f.id, label: `${f.name} (${f.band})` }))}
            onChange={props.onTarget}
          />
        )}
      </div>
      {tabs.length > 1 && (
        <Tabs
          id="orders"
          label={`${c.name}'s orders`}
          class="orders-tabs"
          tabs={tabs}
          selected={tab}
          onSelect={props.onTab}
          fallback="select"
        />
      )}
      <div class="cmd-panel" {...(tabs.length > 1 ? panelProps('orders', tab) : {})}>
        {tab === 'combat' && (
          <>
            {props.weapons.length > 1 && (
              <PickRow
                label="Weapon"
                of="weapon"
                items={props.weapons}
                picked={props.weapon}
                onPick={props.onWeapon}
              />
            )}
            <div class="cmd-groups">
              {!phone && defaults}
              {buttons((x) => !phone || x.weapon !== null)}
            </div>
            {!has('hack') && (
              <HackOrders battle={b} actor={c} target={props.target} onAct={onAct} />
            )}
          </>
        )}
        {tab === 'move' && (
          <div class="cmd-groups">
            {buttons((x) => x.weapon === null)}
            {defaults}
          </div>
        )}
        {tab === 'hack' && <HackOrders battle={b} actor={c} target={props.target} onAct={onAct} />}
        {tab === 'spells' && (
          <>
            <SpellOrders battle={b} actor={c} onAct={onAct} />
            {!has('wands') && <WandOrders battle={b} actor={c} onAct={onAct} />}
          </>
        )}
        {tab === 'wands' && <WandOrders battle={b} actor={c} onAct={onAct} />}
        {tab === 'summons' && <SummonOrders battle={b} actor={c} onAct={onAct} />}
        {tab === 'arts' && <GracedOrders battle={b} actor={c} onAct={onAct} />}
      </div>
    </section>
  );
}
