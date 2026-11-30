import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { instinctLeft } from '../../game/cwn/combat/arts.ts';
import { gracedWhyNot } from '../../game/cwn/combat/graced-actions.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { Select } from '../builder/Field.tsx';

/**
 * Enhanced Reflexes or Alacrity, and Blades of Will, in a fight (CWN 3.6.7.7, 6.3.1.1;
 * docs/rules-adaptation.md, Chrome Wastes Graced).
 */
export function GracedOrders(props: {
  battle: Battle;
  actor: Combatant;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c } = props;
  const [blade, setBlade] = useState('0');
  const kit = c.graced;
  if (!c.reflexes && !kit) return null;
  const reflexes: Action = { kind: 'reflexes', actor: c.id };
  const conjure: Action = { kind: 'conjure', actor: c.id, blade: Number(blade) };
  const button = (label: string, a: Extract<Action, { kind: 'reflexes' | 'conjure' }>) => {
    const why = gracedWhyNot(b, c, a);
    return (
      <button
        type="button"
        disabled={why !== null}
        title={why ?? ''}
        onClick={() => props.onAct(a)}
      >
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Arts">
      {kit?.instinct != null && (
        <p class="hint">Martial Instinct: {instinctLeft(c)} bonus rolls left today</p>
      )}
      {kit && kit.blades.length > 0 && (
        <Select
          label="Blade of will"
          value={blade}
          options={kit.blades.map((w, i) => ({ value: String(i), label: w.name }))}
          onChange={setBlade}
        />
      )}
      <div class="actions">
        {c.reflexes &&
          button(
            `Reflexes (${c.reflexes.uses} left)`,
            reflexes as Extract<Action, { kind: 'reflexes' }>,
          )}
        {kit &&
          kit.blades.length > 0 &&
          button('Conjure', conjure as Extract<Action, { kind: 'conjure' }>)}
      </div>
    </div>
  );
}
