// The Chrome Wastes game's save, in browser storage under a key of its own.
import { WastesWorldSchema, type WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { migrateOperator } from '../roster.ts';

export function parseWastesWorld(text: string | null): WastesWorld | null {
  if (text === null) return null;
  try {
    const raw = JSON.parse(text) as { crew?: unknown };
    // The world keeps its own copies of the operators, saved at their version then.
    const crew = Array.isArray(raw.crew) ? raw.crew.map(migrateOperator) : raw.crew;
    const parsed = WastesWorldSchema.safeParse({ ...raw, crew });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const wastesWorldText = (w: WastesWorld): string => JSON.stringify(w);

/** A save slot's contents: nothing, a world, or text that no longer loads. */
export type WastesSlotSave =
  { kind: 'empty' } | { kind: 'world'; world: WastesWorld } | { kind: 'unreadable' };

export function readWastesSlot(text: string | null): WastesSlotSave {
  if (text === null) return { kind: 'empty' };
  const world = parseWastesWorld(text);
  return world ? { kind: 'world', world } : { kind: 'unreadable' };
}

/**
 * What saving `w` over a slot's stored text writes: the new text (null clears the slot), and the
 * stored text to keep aside when it can't be read.
 */
export function wastesWorldToSave(
  stored: string | null,
  w: WastesWorld | null,
): { text: string | null; backup: string | null } {
  return {
    text: w === null ? null : wastesWorldText(w),
    backup: readWastesSlot(stored).kind === 'unreadable' ? stored : null,
  };
}
