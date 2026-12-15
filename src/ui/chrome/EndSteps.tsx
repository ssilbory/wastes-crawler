import { memoryStick } from '../../data/memory-stick.ts';
import type { OperatorItem } from '../../data/schemas/cwn/index.ts';
import { MAX_GOAL, MAX_NAME } from '../../game/cwn/choices.ts';
import { FREE_ITEM_LIMIT, shopItems, STARTING_FUNDS } from '../../game/cwn/gear.ts';
import { pickableSkills } from '../../game/cwn/skill-picks.ts';
import { modSuffix } from '../../render/mod-view.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { cwn, dollars, skillName } from './data.ts';

const shop = shopItems(cwn);
const KIND_NAMES = { armor: 'Armor', weapon: 'Weapons', gear: 'Mission gear' } as const;
const itemKey = (i: { kind: string; id: string }) => `${i.kind}:${i.id}`;

/** 1.7.4: one more skill, at level-0, or level-1 if it is already level-0. */
export function FreeSkillStep(props: StepProps) {
  const { choices, ev, set } = props;
  const options = pickableSkills(cwn)
    .filter((s) => ev.skillsBeforeFree[s] !== 1)
    .map((s) => ({
      value: s,
      hint: cwn.skills.find((skill) => skill.id === s)?.text,
      label: `${skillName(s)}${ev.skillsBeforeFree[s] === 0 ? ' (to level-1)' : ''}`,
    }));
  return (
    <Step title="6. Free skill" status={ev.steps['free-skill']}>
      <Select
        label="Free skill"
        value={choices.freeSkill ?? ''}
        options={options}
        onChange={(v) => set({ freeSkill: v === '' ? null : v })}
      />
    </Step>
  );
}

/** 1.7.5: $500 of gear plus one item worth up to $1,000. Items marked @ need a Contact. */
export function GearStep(props: StepProps) {
  const { choices, ev, set } = props;
  const { bought, freeItem } = choices.gear;
  const count = (key: string) => bought.find((b) => itemKey(b) === key)?.quantity ?? 0;
  const change = (item: (typeof shop)[number], by: number) => {
    const next = Math.max(0, count(itemKey(item)) + by);
    const rest = bought.filter((b) => itemKey(b) !== itemKey(item));
    set({
      gear: {
        freeItem,
        bought: next === 0 ? rest : [...rest, { kind: item.kind, id: item.id, quantity: next }],
      },
    });
  };
  return (
    <Step title="7. Gear" status={ev.steps.gear}>
      <p>
        {dollars(ev.cash)} of {dollars(STARTING_FUNDS)} left. Gear marked @ needs a Contact to buy,
        so it isn’t for sale yet.
      </p>
      <Select
        label={`One item up to ${dollars(FREE_ITEM_LIMIT)}, free`}
        value={freeItem ? itemKey(freeItem) : ''}
        options={shop
          .filter((s) => s.cost <= FREE_ITEM_LIMIT && !s.restricted)
          .map((s) => ({ value: itemKey(s), label: `${s.name} (${dollars(s.cost)})` }))}
        onChange={(v) => {
          const item = shop.find((s) => itemKey(s) === v);
          set({ gear: { bought, freeItem: item ? { kind: item.kind, id: item.id } : null } });
        }}
      />
      {(['armor', 'weapon', 'gear'] as const).map((kind) => (
        <details key={kind}>
          <summary>{KIND_NAMES[kind]}</summary>
          <table class="shop">
            <tbody>
              {shop
                .filter((s) => s.kind === kind)
                .map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.name}
                      {s.restricted ? ' @' : ''}
                    </td>
                    <td>{dollars(s.cost)}</td>
                    <td>
                      <button
                        type="button"
                        aria-label={`One fewer ${s.name}`}
                        disabled={count(itemKey(s)) === 0}
                        onClick={() => change(s, -1)}
                      >
                        −
                      </button>{' '}
                      {count(itemKey(s))}{' '}
                      <button
                        type="button"
                        aria-label={`One more ${s.name}`}
                        disabled={s.restricted || s.cost > ev.cash}
                        onClick={() => change(s, 1)}
                      >
                        +
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      ))}
    </Step>
  );
}

export function IdentityStep(props: StepProps) {
  const { choices, ev, set } = props;
  return (
    <Step title="10. Name and goal" status={ev.steps.identity}>
      <label class="field">
        <span>Name</span>
        <input
          type="text"
          maxLength={MAX_NAME}
          value={choices.name}
          onInput={(e) => set({ name: (e.target as HTMLInputElement).value })}
        />
      </label>
      <label class="field">
        <span>Goal</span>
        <input
          type="text"
          maxLength={MAX_GOAL}
          value={choices.goal}
          onInput={(e) => set({ goal: (e.target as HTMLInputElement).value })}
        />
      </label>
    </Step>
  );
}

/** "2× Knife, Street Leathers" for an inventory. */
/** A modded weapon's or suit's mods, or that it's on the bench, after its name. */
function fitted({ kind, mods, serial }: OperatorItem): string {
  if (kind !== 'weapon' && kind !== 'armor') return '';
  return modSuffix(cwn, kind, mods) || (serial ? ' (being modded)' : '');
}

export function inventoryText(items: readonly OperatorItem[]): string {
  return items
    .map((i) => {
      const base =
        i.kind === 'gear' && i.id === memoryStick.id
          ? memoryStick.name
          : (shop.find((s) => s.kind === i.kind && s.id === i.id)?.name ?? i.id);
      const name = base + fitted(i);
      return i.quantity > 1 ? `${i.quantity}× ${name}` : name;
    })
    .join(', ');
}
