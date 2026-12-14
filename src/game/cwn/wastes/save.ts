// The Chrome Wastes game's save, in browser storage under a key of its own.
import { WastesWorldSchema, type WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { migrateOperator } from '../roster.ts';
import { clearMissingDeck } from './inventory.ts';

/** Brings a world saved by an older version up to date: 1 kept no known foes or level-ups. */
export function migrateWastesWorld(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  let w = raw as Record<string, unknown>;
  if (w.version === 1) w = { ...w, version: 2, foes: {}, levelUps: {} };
  return w;
}

export function parseWastesWorld(text: string | null): WastesWorld | null {
  if (text === null) return null;
  try {
    const raw = migrateWastesWorld(JSON.parse(text)) as { crew?: unknown };
    // The world keeps its own copies of the operators, saved at their version then.
    const crew = Array.isArray(raw.crew) ? raw.crew.map(migrateOperator) : raw.crew;
    const parsed = WastesWorldSchema.safeParse({ ...raw, crew });
    if (!parsed.success) return null;
    const w = parsed.data;
    w.crew = w.crew.map(clearMissingDeck);
    // A save from before enlisting was kept counts the crew aboard.
    w.enlisted = [...new Set([...w.enlisted, ...w.crew.map((o) => o.id)])];
    return w;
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
