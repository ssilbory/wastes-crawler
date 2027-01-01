import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { levelPlan, takeFreeFocus } from '../../game/character/advance.ts';
import { characterSheet } from '../../game/character/derived.ts';
import { maxForms } from '../../game/character/forms.ts';
import { changeClass, prepareSpells } from '../../game/character/training.ts';
import { trainMember } from '../../game/world/training.ts';
import type { Member, World } from '../../game/world/types.ts';
import { subTabs } from '../../render/town-tabs.ts';
import { levelLine, pointsText } from '../../render/town-view.ts';
import { className, classes, data } from '../builder/data.ts';
import { spellName } from '../builder/MagicStep.tsx';
import { Choice } from './Choice.tsx';
import { FreeFocusForm } from './FocusPicker.tsx';
import { FormsTraining } from './FormsTraining.tsx';
import { NoOne, useBuyer } from './Keepers.tsx';
import { LevelUpDialog } from './LevelUpDialog.tsx';
import { TabPanels, TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

type Step = Parameters<typeof trainMember>[3];

/** Leveling and spending skill points (in a popup), preparing spells, and switching class. */
export function TrainingTab(props: { world: World; act: Act }) {
  const { world: w, act } = props;
  const { buyer: m, pick } = useBuyer(w);
  const [leveling, setLeveling] = useState<string | null>(null);
  if (!m) return <NoOne label="Training">No one living can train.</NoOne>;
  const c = m.character;
  const plan = levelPlan(data, c);
  const magic = characterSheet(c, data).magic;
  const train = (step: Step) => act(() => trainMember(w, data, m.id, step));
  const who = pick('Who');
  return (
    <>
      <TabPanels
        id="training"
        label="In training"
        tabs={subTabs({
          level: 'Level',
          spells: magic !== null && 'Spells',
          forms: maxForms(data, c) > 0 && 'Forms',
          class: 'Class',
        })}
        panel={(key) =>
          ({
            level: () => (
              <TownPages
                label="Training"
                head={who}
                foot={
                  <button
                    type="button"
                    class={plan ? 'create' : undefined}
                    onClick={() => setLeveling(m.id)}
                  >
                    {plan ? 'Level up' : 'Spend skill points'}
                  </button>
                }
              >
                <p>
                  {className(c.classes.current)} · {levelLine(data, c)} · {pointsText(c)}
                </p>
                {c.advancement.freeFoci && (
                  <FreeFocusForm
                    key={m.id}
                    character={c}
                    onTake={(choice) => train((x) => takeFreeFocus(data, x, choice))}
                  />
                )}
              </TownPages>
            ),
            spells: () =>
              magic && (
                <TownPages
                  label="Prepared spells"
                  head={
                    <>
                      {who}
                      <p>
                        {c.spells.prepared.length} of {magic.slots.spellsPrepared} prepared
                      </p>
                    </>
                  }
                >
                  <div class="checks">
                    {c.spells.known.map((id) => {
                      const on = c.spells.prepared.includes(id);
                      const next = on
                        ? c.spells.prepared.filter((x) => x !== id)
                        : [...c.spells.prepared, id];
                      return (
                        <label key={id}>
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => train((x) => prepareSpells(data, x, next))}
                          />{' '}
                          {spellName(id)}
                        </label>
                      );
                    })}
                  </div>
                </TownPages>
              ),
            forms: () => <FormsTraining key={m.id} world={w} member={m} head={who} act={act} />,
            class: () => <ClassSwitch key={m.id} member={m} head={who} train={train} />,
          })[key]()
        }
      />
      {leveling !== null && (
        <LevelUpDialog
          key={leveling}
          world={w}
          memberId={leveling}
          act={act}
          onClose={() => setLeveling(null)}
        />
      )}
    </>
  );
}

/** Changes the class that new levels go into, once sure. */
function ClassSwitch(props: {
  member: Member;
  head: ComponentChildren;
  train: (step: Step) => void;
}) {
  const c = props.member.character;
  const [target, setTarget] = useState(classes[0]?.id ?? '');
  const [confirming, setConfirming] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const was = useRef(confirming);
  // Each press takes its own button away, and the focus with it: to Cancel, and back.
  useLayoutEffect(() => {
    if (was.current !== confirming) button.current?.focus();
    was.current = confirming;
  }, [confirming]);
  return (
    <TownPages
      label="Class"
      head={props.head}
      foot={
        confirming ? (
          <div class="actions" role="group" aria-label="Confirm class switch">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                props.train((x) => changeClass(data, x, target));
              }}
            >
              Confirm switch
            </button>
            <button
              ref={button}
              type="button"
              class="secondary"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button ref={button} type="button" onClick={() => setConfirming(true)}>
            Switch class
          </button>
        )
      }
    >
      {confirming ? (
        <p role="status">
          Switch {c.name} from {className(c.classes.current)} to {className(target)}? New levels
          will go into {className(target)}.
        </p>
      ) : (
        <>
          <div class="button-lines">
            <Choice
              label="Switch to"
              value={target}
              options={classes.map((k) => ({ value: k.id, label: k.label }))}
              onPick={setTarget}
            />
          </div>
          <p class="hint">
            New levels go into the current class. Switching needs 4th level in it, and earlier
            classes keep their levels. A switch can be taken back until a level is taken in the new
            class.
          </p>
        </>
      )}
    </TownPages>
  );
}
