import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { isUp } from '../../game/cwn/combat/attack.ts';
import { costNow, formIn, summonWhyNot } from '../../game/cwn/combat/spirits.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { Select } from '../builder/Field.tsx';

/**
 * A summoner's spirits in a fight (CWN 6.2.3.2, 6.2.4; docs/rules-adaptation.md, Chrome Wastes
 * summoners): an immediate summoning from a saved design, or a spirit of theirs dispelled.
 */
export function SummonOrders(props: {
  battle: Battle;
  actor: Combatant;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c } = props;
  const kit = c.summon;
  const [design, setDesign] = useState(kit?.designs[0]?.id ?? '');
  if (!kit) return null;
  const d = kit.designs.find((x) => x.id === design) ?? kit.designs[0];
  const mine = b.combatants.filter((x) => x.spirit?.summoner === c.id && isUp(x));
  // Banishing others' spirits (6.2.4): those a banishment can reach now.
  const foes = b.combatants.filter(
    (x) =>
      x.spirit &&
      x.side !== c.side &&
      summonWhyNot(b, c, { kind: 'banish', actor: c.id, spirit: x.id }) === null,
  );
  const summon: Action | null = d ? { kind: 'summon', actor: c.id, design: d.id } : null;
  const why = summon ? summonWhyNot(b, c, summon as Extract<Action, { kind: 'summon' }>) : null;
  return (
    <div role="group" aria-label="Spirits">
      <p class="hint">
        Summoner Effort {kit.effort} left · spirits' hit dice {kit.hitDice} of {kit.level}
      </p>
      {kit.designs.length === 0 ? (
        <p class="hint">No spirit designs yet: make them at the rig.</p>
      ) : (
        <Select
          label="Spirit"
          value={d?.id ?? ''}
          options={kit.designs.map((x) => ({
            value: x.id,
            label: `${x.name} (${formIn(kit, x).name}, ${costNow(kit, x)} Effort)`,
          }))}
          onChange={setDesign}
        />
      )}
      {why && <p class="hint">{why}</p>}
      <div class="actions">
        {summon && !why && (
          <button type="button" onClick={() => props.onAct(summon)}>
            Summon
          </button>
        )}
        {foes.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => props.onAct({ kind: 'banish', actor: c.id, spirit: s.id })}
          >
            Banish {s.name}
          </button>
        ))}
        {mine.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => props.onAct({ kind: 'dispel-spirit', actor: c.id, spirit: s.id })}
          >
            Dispel {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
