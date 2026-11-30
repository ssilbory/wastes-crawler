import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { castWhyNot, type CastAction } from '../../game/cwn/combat/casting.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { Select } from '../builder/Field.tsx';

const ORDERS = [
  { value: 'attack-ally', label: 'Attack one of its own' },
  { value: 'flee', label: 'Flee' },
];

/** What a day's Effort buys where a spell offers the choice (6.1.3.5). */
const DAY_CHOICE: Record<string, string> = {
  emotion: 'Wider fear: every foe in its band (Effort for the day)',
  triage: 'Spare them the Strain (Effort for the day)',
};

/**
 * A mage's spells in a fight (CWN 6.1.3; docs/rules-adaptation.md, Chrome Wastes mages): a
 * prepared spell at a target it can reach, overcast if need be, and Haste's extra action.
 */
export function SpellOrders(props: {
  battle: Battle;
  actor: Combatant;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c } = props;
  const mage = c.mage;
  const [spell, setSpell] = useState(mage?.prepared[0]?.id ?? '');
  const [target, setTarget] = useState('');
  const [overcast, setOvercast] = useState(false);
  const [day, setDay] = useState(false);
  const [order, setOrder] = useState<'attack-ally' | 'flee'>('flee');
  const hasten: CastAction = { kind: 'hasten', actor: c.id };
  const hasted = castWhyNot(b, c, hasten) === null;
  if (!mage && !hasted) return null;
  const cast = (t: string): CastAction => ({
    kind: 'cast',
    actor: c.id,
    spell,
    target: t,
    ...(overcast ? { overcast } : {}),
    ...(day ? { day } : {}),
    ...(spell === 'compulsion' ? { order } : {}),
  });
  const targets = b.combatants.filter((x) => castWhyNot(b, c, cast(x.id)) === null);
  const t = targets.find((x) => x.id === target) ?? targets[0];
  const why = t ? null : castWhyNot(b, c, cast(b.combatants[0]?.id ?? ''));
  return (
    <div role="group" aria-label="Spells">
      {mage && mage.prepared.length > 0 && (
        <>
          <p class="hint">
            Effort {mage.effort} left ({mage.dayCommitted} committed for the day)
            {c.strain ? ` · room for ${c.strain.room} more System Strain` : ''}
            {mage.disrupt !== null ? ' · Disrupt charged: punch to use it' : ''}
          </p>
          <Select
            label="Spell"
            value={spell}
            options={mage.prepared.map((s) => ({
              value: s.id,
              label: `${s.name} (${s.effort.join('/')})`,
            }))}
            onChange={setSpell}
          />
          <Select
            label="Spell target"
            value={t?.id ?? ''}
            options={targets.map((x) => ({ value: x.id, label: `${x.name} (${x.band})` }))}
            onChange={setTarget}
          />
          {spell === 'compulsion' && (
            <Select
              label="Command"
              value={order}
              options={ORDERS}
              onChange={(v) => setOrder(v as 'attack-ally' | 'flee')}
            />
          )}
          {DAY_CHOICE[spell] && (
            <label class="check">
              <input type="checkbox" checked={day} onChange={() => setDay(!day)} />
              {DAY_CHOICE[spell]}
            </label>
          )}
          <label class="check">
            <input type="checkbox" checked={overcast} onChange={() => setOvercast(!overcast)} />
            Overcast: no Effort, but a roll on the overcasting table
          </label>
          {why && <p class="hint">{why}</p>}
        </>
      )}
      <div class="actions">
        {t && (
          <button type="button" onClick={() => props.onAct(cast(t.id))}>
            Cast
          </button>
        )}
        {hasted && (
          <button type="button" onClick={() => props.onAct(hasten)}>
            Hasted extra action
          </button>
        )}
      </div>
    </div>
  );
}
