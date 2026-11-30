import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { wandWhyNot, type WandAction } from '../../game/cwn/combat/wands.ts';
import { Select } from '../builder/Field.tsx';

/** Linked wands in a fight (CWN 6.4.3; docs/rules-adaptation.md, Chrome Wastes magic items). */
export function WandOrders(props: {
  battle: Battle;
  actor: Combatant;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c } = props;
  const [wand, setWand] = useState('0');
  const [target, setTarget] = useState('');
  if (c.wands.length === 0) return null;
  const fire = (t: string): WandAction => ({
    kind: 'wand',
    actor: c.id,
    wand: Number(wand),
    target: t,
  });
  const targets = b.combatants.filter((x) => wandWhyNot(b, c, fire(x.id)) === null);
  const t = targets.find((x) => x.id === target) ?? targets[0];
  return (
    <div role="group" aria-label="Wands">
      <Select
        label="Wand"
        value={wand}
        options={c.wands.map((w, i) => ({ value: String(i), label: `${w.name} (${w.charges})` }))}
        onChange={setWand}
      />
      {targets.length > 0 ? (
        <Select
          label="At"
          value={t?.id ?? ''}
          options={targets.map((x) => ({ value: x.id, label: x.name }))}
          onChange={setTarget}
        />
      ) : (
        <p class="hint">{wandWhyNot(b, c, fire(c.id))}</p>
      )}
      <div class="actions">
        {t && (
          <button type="button" onClick={() => props.onAct(fire(t.id))}>
            Fire wand
          </button>
        )}
      </div>
    </div>
  );
}
