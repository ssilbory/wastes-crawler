// Present choices the game has already offered. A row preview describes who stands in
// the row, never who will save, resist the spell or be immune to it.
import type { Choice, Command } from '../game/combat/commands.ts';
import { slotFighters, type SideView, type SlotView } from './arena-view.ts';

export interface Fighter {
  slot: SlotView;
  far: boolean;
  position: string;
}

export interface FightTarget {
  key: string;
  choice: Choice;
  fighters: Fighter[];
  position: string;
}

function members(side: SideView, far: boolean) {
  return side.rows.flatMap((row, index) =>
    row.flatMap((slot, column) => {
      if (!slot) return [];
      const position = side.rowNames[index] + ' · Slot ' + (column + 1);
      return slotFighters(slot).map((s, i) => ({
        slot: s,
        far,
        position: slot.shared ? position + ' · ' + (i + 1) : position,
        row: index,
      }));
    }),
  );
}

/** Keep the choice's identity across reordering, including spells from different items. */
export function fightTargets(command: Command, far: SideView, near: SideView): FightTarget[] {
  if (command.group === 'move' || command.group === 'wait') return [];
  const field = [...members(far, true), ...members(near, false)];
  return command.choices.flatMap((choice) => {
    const { action, targetId } = choice;
    const row = action.kind === 'cast' || action.kind === 'invoke' ? action.row : undefined;
    if (row === undefined && !targetId) return [];
    const fighters = field.filter(({ slot, far, row: index }) =>
      row === undefined
        ? slot.id === targetId
        : far && index === row && (slot.status === 'active' || slot.status === 'asleep'),
    );
    const first = fighters[0];
    // Keep absent targets in the preview flow. Never fall back to immediate execution.
    const position =
      row === undefined
        ? (first?.position ?? 'Off field')
        : far.rowNames[row] +
          ' row · ' +
          fighters.length +
          (fighters.length === 1 ? ' target' : ' targets');
    return [{ key: JSON.stringify(action), choice, fighters, position }];
  });
}

/** Several devices, spells or potions can share a field button. Keep the chosen one
 * when changing its recipient or row. */
export function targetAt(targets: FightTarget[], preview: FightTarget | undefined, id: string) {
  const matches = targets.filter((t) => t.fighters.some((f) => f.slot.id === id));
  const previous = preview?.choice.action;
  const same = matches.find(({ choice: { action } }) => {
    if (previous?.kind === 'invoke')
      return (
        action.kind === 'invoke' && action.item === previous.item && action.spell === previous.spell
      );
    if (previous?.kind === 'potion')
      return action.kind === 'potion' && action.item === previous.item;
    return false;
  });
  return same ?? matches[0];
}
