// The Chrome Wastes game's save, in browser storage under a key of its own.
import { WastesWorldSchema, type WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { migrateOperator } from '../roster.ts';
import { clearMissingDeck } from './inventory.ts';

/** The one job there was before version 3, kept as a flag of its own, and how far each flag was. */
const CONTRACT = 'transit-records';
const CONTRACT_STATES: Record<string, { status: string; step: number }> = {
  active: { status: 'active', step: 0 },
  completed: { status: 'done', step: 1 },
};

/** The contract flag as jobs taken. It kept no day, and the job has no deadline to count from it. */
function contractQuests(flag: unknown): Record<string, unknown> {
  const state = CONTRACT_STATES[String(flag)];
  return state ? { [CONTRACT]: { ...state, acceptedDay: 1 } } : {};
}

/** The Dragon Wastes' table lines for the orc warboss and the dragon, dropped in version 4. */
const DROPPED = { map: 'dragon-wastes', lines: [1, 5] };

/** Where a version 3 table line is now, or -1 (none met) for a dropped one. */
const lineNow = (line: number): number =>
  DROPPED.lines.includes(line) ? -1 : line - DROPPED.lines.filter((d) => d < line).length;

/** The encounter waiting and those scouted, kept by table line, after the Dragon Wastes lost two. */
function movedLines(w: Record<string, unknown>): Record<string, unknown> {
  const { encounter, scouted } = w as {
    encounter: { entry: number } | null;
    scouted: Record<string, number>;
  };
  const entry = encounter ? lineNow(encounter.entry) : -1;
  return {
    encounter: entry < 0 ? null : { ...encounter, entry },
    scouted: Object.fromEntries(Object.entries(scouted).map(([k, line]) => [k, lineNow(line)])),
  };
}

/** Stolen vehicles waiting at the rig, kept in the fleet from version 7 (Kept vehicles). */
function fleetFromStash(w: Record<string, unknown>): Record<string, unknown> {
  const { vehicles = [], ...stash } = (w.stash ?? {}) as { vehicles?: object[] };
  const fleet = vehicles.map((v, i) => ({ ...v, uid: `vehicle-${i + 1}` }));
  return { ...w, version: 7, stash, fleet };
}

/**
 * Brings a world saved by an older version up to date: 1 kept no known foes or level-ups, 2 kept a
 * contract flag, or none, in place of jobs, 3 numbered the Dragon Wastes' encounters otherwise,
 * 4 had no passengers, 5 never split the crew, and 6 kept stolen vehicles in the stash.
 */
export function migrateWastesWorld(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  let w = raw as Record<string, unknown>;
  if (w.version === 1) w = { ...w, version: 2, foes: {}, levelUps: {} };
  if (w.version === 2) {
    const { contract, ...rest } = w;
    w = { ...rest, version: 3, quests: contractQuests(contract) };
  }
  if (w.version === 3) w = { ...w, ...(w.map === DROPPED.map ? movedLines(w) : {}), version: 4 };
  if (w.version === 4) w = { ...w, version: 5, passengers: [], freedCaptive: null };
  if (w.version === 5) w = { ...w, version: 6, away: null };
  if (w.version === 6) w = fleetFromStash(w);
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
