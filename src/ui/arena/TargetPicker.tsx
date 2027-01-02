import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import type { Command } from '../../game/combat/commands.ts';
import type { Action } from '../../game/combat/types.ts';
import { placeParts } from '../../render/chip-name.ts';
import { splitCost } from '../../render/fight-orders.ts';
import type { FightTarget } from '../../render/fight-targets.ts';
import { Figure } from './Figure.tsx';
import { KeyHint, NUMBER_KEYS, OrderPages } from './OrderPages.tsx';
import type { Note } from './Slot.tsx';
import './targets.css';

/** Focus previews a choice. Only a deliberate Enter or the separate action button commits it. */
export function targetKeys(e: KeyboardEvent, confirm: () => void) {
  if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) confirm();
}

/** Two lines: who, and the odds or what it costs, with where they stand as there is room. */
function TargetLabel(props: { target: FightTarget; note: Note | null }) {
  const { target, note } = props;
  const { name, cost } = splitCost(target.choice.label);
  const { stem, place } = placeParts(name);
  return (
    <>
      <span class="aim-portraits" aria-hidden="true">
        {target.fighters.map(
          ({ slot, far }) =>
            slot.figure && (
              <Figure
                key={slot.id}
                figure={slot.figure}
                far={far}
                down={slot.status === 'dying' || slot.status === 'stable'}
              />
            ),
        )}
      </span>
      <span class="aim-name">
        <span class="aim-stem">{stem}</span>
        {place && ' '}
        {place && <span>{place}</span>}
      </span>
      <span class="aim-says">
        {note && <span class="odds">{note.chance} to hit </span>}
        {cost && <span class="order-cost">{cost} </span>}
        <small class="aim-place">{target.position}</small>
      </span>
    </>
  );
}

const VERBS: Partial<Record<Action['kind'], string>> = {
  attack: 'Attack',
  cast: 'Cast',
  invoke: 'Use item',
  potion: 'Drink',
};

const PROMPTS: Record<string, string> = {
  move: 'a slot',
  gear: 'an item',
  hold: 'whose turn to wait for',
  shift: 'a form',
};

/**
 * Whom, or what, the order picked is for. A target is previewed on the field and confirmed with a
 * button of its own; a choice with no one to aim at is made as it is pressed.
 */
export function TargetPicker(props: {
  command: Command;
  targets: FightTarget[];
  preview: FightTarget | undefined;
  noteOf: (action: Action) => Note | null;
  sought: Action | null;
  onPreview: (target: FightTarget | null) => void;
  onConfirm: () => void;
  onChoose: (action: Action) => void;
  onBack: () => void;
}) {
  const { command, targets, preview, noteOf, onPreview, onConfirm, sought } = props;
  const aiming = targets.length > 0;
  const seek = useMemo(() => sought && { key: JSON.stringify(sought) }, [sought]);
  const back = (
    <button type="button" class="secondary" aria-keyshortcuts="Backspace" onClick={props.onBack}>
      Back
    </button>
  );
  const note = preview && noteOf(preview.choice.action);
  const bar = (says: ComponentChildren) => (
    <div class="aim-bar" aria-live="polite" aria-atomic="true">
      <strong>{command.label}</strong>
      <span>{says}</span>
    </div>
  );
  if (!aiming)
    return (
      <>
        {bar(`Choose ${PROMPTS[command.key] ?? 'a target'}`)}
        <OrderPages
          label="Choices"
          kind="choices"
          items={command.choices}
          keyOf={(ch) => JSON.stringify(ch.action)}
          seek={seek}
          onKey={(ch) => props.onChoose(ch.action)}
          before={back}
          button={(ch, i) => (
            <button
              key={ch.label}
              type="button"
              class={seek?.key === JSON.stringify(ch.action) ? 'order sought' : 'order'}
              title={ch.label}
              aria-keyshortcuts={NUMBER_KEYS[i]}
              onClick={() => props.onChoose(ch.action)}
            >
              <KeyHint index={i} />
              <span class="order-text">{ch.label}</span>
            </button>
          )}
        />
      </>
    );
  return (
    <>
      {bar(
        preview
          ? [preview.choice.label, preview.position, note?.text].filter(Boolean).join(' · ')
          : 'Choose a target',
      )}
      <OrderPages
        label="Targets"
        kind={targets.some((t) => t.choice.targetId === undefined) ? 'rows' : 'aims'}
        items={targets}
        keyOf={(t) => t.key}
        at={preview?.key}
        onTurn={() => onPreview(null)}
        onKey={(t) => {
          document.querySelector<HTMLElement>(`[data-aim="${CSS.escape(t.key)}"]`)?.focus();
          onPreview(t);
        }}
        before={back}
        after={
          <button
            type="button"
            class="create aim-confirm"
            aria-keyshortcuts="Enter"
            disabled={!preview}
            onClick={onConfirm}
          >
            {(preview && VERBS[preview.choice.action.kind]) ?? 'Confirm'}
          </button>
        }
        button={(t, i) => {
          const odds = noteOf(t.choice.action);
          return (
            <button
              type="button"
              key={t.key}
              data-aim={t.key}
              class={t.fighters[0]?.far ? 'aim-choice foe' : 'aim-choice'}
              aria-pressed={t === preview}
              title={[t.choice.label, t.position, odds?.text].filter(Boolean).join(' · ')}
              aria-keyshortcuts={NUMBER_KEYS[i]}
              onFocus={() => onPreview(t)}
              onClick={() => onPreview(t)}
              onKeyDown={(e) => {
                if (t === preview) targetKeys(e, onConfirm);
              }}
            >
              <KeyHint index={i} />
              <TargetLabel target={t} note={odds} />
            </button>
          );
        }}
      />
    </>
  );
}
