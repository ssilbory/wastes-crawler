import { useLayoutEffect, useRef } from 'preact/hooks';
import { PHONE } from '../media.ts';
import type { FightTarget } from '../../render/fight-targets.ts';
import { Figure } from './Figure.tsx';
import './targets.css';

/** Desktop has two independent scrollers. On phones leave the tapped control in view. */
export function useTargetView(preview: FightTarget | undefined) {
  const main = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = main.current;
    if (!root || !preview) return;
    const reveal = () => {
      if (matchMedia(PHONE).matches) return;
      const first = root.querySelector('.slot.aimed');
      const row = preview.fighters.length > 1 && first?.closest('.field-row');
      const field = root.querySelector('.battlefield');
      if (row && field && row.clientHeight <= field.clientHeight)
        row.scrollIntoView({ block: 'nearest' });
      else if (!field?.contains(document.activeElement))
        first?.scrollIntoView({ block: 'nearest' });
      root.querySelector('.aim-choice[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    };
    reveal();
    window.addEventListener('resize', reveal);
    return () => window.removeEventListener('resize', reveal);
  }, [preview?.key]);
  return main;
}

export function TargetLabel({ target }: { target: FightTarget }) {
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
        {target.choice.label}
        <small>{target.position}</small>
      </span>
    </>
  );
}

/** Focus previews a choice. Only a deliberate Enter or the separate action button commits it. */
export function targetKeys(e: KeyboardEvent, confirm: () => void) {
  if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) confirm();
}

export function TargetBar(props: {
  label: string;
  target: FightTarget | undefined;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const { target } = props;
  const kind = target?.choice.action.kind;
  const verb =
    kind === 'attack'
      ? 'Attack'
      : kind === 'cast'
        ? 'Cast'
        : kind === 'invoke'
          ? 'Use item'
          : kind === 'potion'
            ? 'Drink'
            : 'Confirm';
  return (
    <div class="aim-bar">
      <button type="button" class="secondary" aria-keyshortcuts="Backspace" onClick={props.onBack}>
        Back
      </button>
      <div aria-live="polite" aria-atomic="true">
        <strong>{props.label}</strong>
        {target ? (
          <span>
            {target.choice.label} · {target.position}
          </span>
        ) : (
          <span>Choose a target</span>
        )}
      </div>
      <button
        type="button"
        class="create aim-confirm"
        aria-keyshortcuts="Enter"
        disabled={!target}
        onClick={props.onConfirm}
      >
        {target ? verb : 'Confirm'}
      </button>
    </div>
  );
}
