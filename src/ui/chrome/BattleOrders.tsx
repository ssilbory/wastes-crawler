import { castWhyNot } from '../../game/cwn/combat/casting.ts';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { isUp } from '../../game/cwn/combat/attack.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import type { Command } from '../../render/cwn-commands.ts';
import { Select } from '../builder/Field.tsx';
import { panelProps, Tabs } from '../tabs.tsx';
import { DefaultOrder } from './DefaultOrder.tsx';
import { GracedOrders } from './GracedOrders.tsx';
import { HackOrders } from './HackOrders.tsx';
import { SpellOrders } from './SpellOrders.tsx';
import { SummonOrders } from './SummonOrders.tsx';
import { WandOrders } from './WandOrders.tsx';

/** Who can be aimed at: foes still up and not riding inside something (shoot the vehicle). */
export const targets = (b: Battle) =>
  b.combatants.filter((x) => x.side === 'enemy' && isUp(x) && !x.aboard);

/** The keys for the first ten commands: 1 to 9, then 0. */
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export type OrdersTab = 'combat' | 'spells' | 'summons' | 'arts';

/** The tabs an operator has (Sam's ask, 2026-11-29): combat always, then any magic of theirs. */
export function tabsOf(b: Battle, c: Combatant): { key: OrdersTab; label: string }[] {
  const hasted = castWhyNot(b, c, { kind: 'hasten', actor: c.id }) === null;
  return [
    { key: 'combat', label: 'Combat' },
    ...(c.mage || hasted || c.wands.length > 0
      ? [{ key: 'spells' as const, label: 'Spells' }]
      : []),
    ...(c.summon ? [{ key: 'summons' as const, label: 'Summons' }] : []),
    ...(c.graced || c.reflexes ? [{ key: 'arts' as const, label: 'Arts' }] : []),
  ];
}

/**
 * The acting operator's orders: the numbered commands by kind, with hacking, on the Combat tab;
 * spells and wands, summoning, and the Graced's arts each on a tab of their own.
 */
export function BattleOrders(props: {
  battle: Battle;
  actor: Combatant;
  target: Combatant | undefined;
  commands: Command[];
  tab: OrdersTab;
  onTab: (t: OrdersTab) => void;
  onTarget: (id: string) => void;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c, commands } = props;
  const groups = [...new Set(commands.map((x) => x.group))];
  const tabs = tabsOf(b, c);
  const tab = tabs.some((t) => t.key === props.tab) ? props.tab : 'combat';
  return (
    <section class="sheet battle-orders" aria-label={`${c.name}'s orders`}>
      <div class="orders-head">
        <h2>
          {c.name}: {c.mainUsed ? 'Main spent' : 'Main ready'},{' '}
          {c.moveUsed ? 'Move spent' : 'Move ready'}
          {c.driving ? ' · at the wheel' : ''}
        </h2>
        <Select
          label="Target"
          value={props.target?.id ?? ''}
          options={targets(b).map((f) => ({ value: f.id, label: `${f.name} (${f.band})` }))}
          onChange={props.onTarget}
        />
      </div>
      {tabs.length > 1 && (
        <Tabs
          id="orders"
          label={`${c.name}'s orders`}
          class="orders-tabs"
          tabs={tabs}
          selected={tab}
          onSelect={props.onTab}
        />
      )}
      <div class="cmd-groups" {...(tabs.length > 1 ? panelProps('orders', tab) : {})}>
        {tab === 'combat' && (
          <>
            {c.kind === 'operator' && (
              <DefaultOrder actor={c.id} commands={commands} onAct={props.onAct} />
            )}
            {groups.map((g) => (
              <div key={g} class="cmd-group" role="group" aria-label={g}>
                <h3>{g}</h3>
                {commands.map((x, i) =>
                  x.group !== g ? null : (
                    <button
                      key={i}
                      type="button"
                      class="cmd"
                      disabled={x.why !== null}
                      title={x.why ?? undefined}
                      onClick={() => props.onAct(x.action)}
                    >
                      {KEYS[i] && <kbd aria-hidden="true">{KEYS[i]}</kbd>}
                      {x.label}
                    </button>
                  ),
                )}
              </div>
            ))}
            <HackOrders battle={b} actor={c} target={props.target} onAct={props.onAct} />
          </>
        )}
        {tab === 'spells' && (
          <>
            <SpellOrders battle={b} actor={c} onAct={props.onAct} />
            <WandOrders battle={b} actor={c} onAct={props.onAct} />
          </>
        )}
        {tab === 'summons' && <SummonOrders battle={b} actor={c} onAct={props.onAct} />}
        {tab === 'arts' && <GracedOrders battle={b} actor={c} onAct={props.onAct} />}
      </div>
    </section>
  );
}
