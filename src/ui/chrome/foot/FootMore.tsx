import { useState } from 'preact/hooks';
import type { Action } from '../../../game/cwn/combat/actions.ts';
import type { Battle, Combatant } from '../../../game/cwn/combat/types.ts';
import { targets } from '../../../render/cwn-commands.ts';
import { machinesOf } from '../../../render/cwn-hacking.ts';
import {
  coverShown,
  defaultOrders,
  droneRows,
  kitShown,
  moreTabs,
  type MoreTab,
} from '../../../render/foot/foot-more.ts';
import { teamShown } from '../../../render/foot/foot-team.ts';
import { Select } from '../../builder/Field.tsx';
import { Pages } from '../../Pages.tsx';
import { Popup } from '../../Popup.tsx';
import { panelProps, Tabs } from '../../tabs.tsx';
import { DefaultOrder } from '../DefaultOrder.tsx';
import { GracedOrders } from '../GracedOrders.tsx';
import { HackOrders } from '../HackOrders.tsx';
import { SpellOrders } from '../SpellOrders.tsx';
import { SummonOrders } from '../SummonOrders.tsx';
import { WandOrders } from '../WandOrders.tsx';
import { OrderRows } from './OrderRows.tsx';

/**
 * Everything the short list of orders leaves out, a kind to a tab: gear, team moves, cover, drones,
 * hacking, spells and wands, spirits, and arts. It closes once an order is given, and says why if one is refused.
 */
export function FootMore(props: {
  battle: Battle;
  actor: Combatant;
  target: Combatant | undefined;
  /** Which of their weapons is in hand, for the default order. */
  hand: number;
  /** Why the last order was refused. */
  message: string | null;
  onTarget: (id: string) => void;
  onAct: (a: Action) => void;
  /** Auto-resolve, where it isn't in the bar. */
  onAuto: (() => void) | null;
  onClose: () => void;
}) {
  const { battle: b, actor: c, target: t, onAct } = props;
  const tabs = moreTabs(b, c);
  const hackable = t && machinesOf(b, c).some((m) => m.id === t.id);
  const [tab, setTab] = useState<MoreTab>(hackable ? 'hack' : 'kit');
  const shown = tabs.some((x) => x.key === tab) ? tab : 'kit';
  const kit = kitShown(b, c);
  const drones = droneRows(b, c, t).filter((r) => r.why === null);
  const aim = (
    <Select
      label="Target"
      value={t?.id ?? ''}
      placeholder={false}
      options={targets(b).map((f) => ({ value: f.id, label: `${f.name} (${f.band})` }))}
      onChange={props.onTarget}
    />
  );
  return (
    <Popup
      size="screen"
      class="foot-more"
      label="More orders"
      title={`${c.name}: more orders`}
      onClose={props.onClose}
    >
      {tabs.length > 1 && (
        <Tabs
          id="foot-more"
          label="Kinds of order"
          tabs={tabs}
          selected={shown}
          onSelect={setTab}
          fallback="select"
        />
      )}
      {props.message && (
        <p class="error" role="alert">
          {props.message}
        </p>
      )}
      <div class="foot-more-panel" {...(tabs.length > 1 ? panelProps('foot-more', shown) : {})}>
        <Pages label="Orders" of={shown} follow>
          {shown === 'kit' && (
            <>
              {kit.length > 0 ? (
                <OrderRows rows={kit} onAct={onAct} />
              ) : (
                <p class="hint">Nothing to reload or ready, and no one needs first aid.</p>
              )}
              <DefaultOrder
                actor={c.id}
                commands={defaultOrders(b, c, t, props.hand)}
                onAct={onAct}
              />
              {props.onAuto && (
                <button type="button" class="foot-auto" onClick={props.onAuto}>
                  Auto-resolve
                </button>
              )}
            </>
          )}
          {shown === 'team' && (
            <>
              {aim}
              <OrderRows rows={teamShown(b, c, t, props.hand)} onAct={onAct} />
            </>
          )}
          {shown === 'cover' && <OrderRows rows={coverShown(b, c)} onAct={onAct} />}
          {shown === 'drones' && (
            <>
              {aim}
              {drones.length > 0 ? (
                <OrderRows rows={drones} onAct={onAct} />
              ) : (
                <p class="hint">Nothing they can do now.</p>
              )}
            </>
          )}
          {shown === 'hack' && (
            <>
              {aim}
              <HackOrders
                battle={b}
                actor={c}
                target={t}
                onAct={onAct}
                {...(hackable ? { first: t.id } : {})}
              />
            </>
          )}
          {shown === 'spells' && (
            <>
              <SpellOrders battle={b} actor={c} onAct={onAct} />
              <WandOrders battle={b} actor={c} onAct={onAct} />
            </>
          )}
          {shown === 'summons' && <SummonOrders battle={b} actor={c} onAct={onAct} />}
          {shown === 'arts' && <GracedOrders battle={b} actor={c} onAct={onAct} />}
        </Pages>
      </div>
    </Popup>
  );
}
