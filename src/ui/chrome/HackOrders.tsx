import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import { isUp } from '../../game/cwn/combat/attack.ts';
import { DRONE_VERBS } from '../../game/cwn/combat/hacking.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { Select } from '../builder/Field.tsx';

/**
 * Hacking foes' machines in a fight (CWN 4.2.2, 4.3.4; docs/rules-adaptation.md, Hacking in
 * fights): a drone Verb at a machine, on the Main action or the Hacker's free one, and commands
 * to the machines this operator holds with Hijack.
 */
export function HackOrders(props: {
  battle: Battle;
  actor: Combatant;
  target: Combatant | undefined;
  onAct: (a: Action) => void;
}) {
  const { battle: b, actor: c, target: t } = props;
  const kit = c.kit;
  const verbs = kit ? DRONE_VERBS.filter((v) => kit.verbs[v]) : [];
  const machines = b.combatants.filter((x) => x.side !== c.side && x.hackable && isUp(x));
  const held = b.combatants.filter((x) => x.hijackedBy === c.id && isUp(x));
  const [verb, setVerb] = useState(verbs[0] ?? '');
  const [machine, setMachine] = useState(machines[0]?.id ?? '');
  if (!kit || (verbs.length === 0 && held.length === 0)) return null;
  const m = machines.find((x) => x.id === machine) ?? machines[0];
  const v = verbs.includes(verb) ? verb : verbs[0];
  const order = verb === 'hijack' && t && t.id !== m?.id ? t.id : undefined;
  const button = (label: string, a: Action) => (
    <button type="button" key={label} onClick={() => props.onAct(a)}>
      {label}
    </button>
  );
  const hack = (free: boolean): Action | null =>
    v && m
      ? { kind: 'hack', actor: c.id, verb: v, target: m.id, free, ...(order ? { order } : {}) }
      : null;
  const main = hack(false);
  const free = hack(true);
  return (
    <div role="group" aria-label="Hacking">
      {verbs.length > 0 && machines.length > 0 && (
        <>
          <Select
            label="Hack"
            value={v ?? ''}
            options={verbs.map((x) => ({
              value: x,
              label: `${kit.verbs[x]?.name} Drone (Access ${kit.verbs[x]?.access}, Access left ${b.access[c.id] ?? 0})`,
            }))}
            onChange={setVerb}
          />
          <Select
            label="Machine"
            value={m?.id ?? ''}
            options={machines.map((x) => ({ value: x.id, label: `${x.name} (${x.band})` }))}
            onChange={setMachine}
          />
          {v === 'hijack' && (
            <p class="hint">A Hijacked machine attacks the Target above at once.</p>
          )}
          <div class="actions">
            {main && button('Hack (Main)', main)}
            {free && kit.hacker && button('Hack (free)', free)}
          </div>
        </>
      )}
      <div class="actions">
        {t &&
          held.map((h) =>
            button(`${h.name}: attack ${t.name}`, {
              kind: 'command',
              actor: c.id,
              machine: h.id,
              target: t.id,
            }),
          )}
      </div>
    </div>
  );
}
