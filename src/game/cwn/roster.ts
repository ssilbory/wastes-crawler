// The Chrome Wastes roster: its own list of operators, kept apart from the fantasy characters.
import {
  OperatorRosterSchema,
  OperatorSchema,
  type Operator,
} from '../../data/schemas/cwn/index.ts';
import { memoryStick } from '../../data/memory-stick.ts';

export interface LoadedOperators {
  operators: Operator[];
  /** Why stored operators were skipped. */
  errors: string[];
}

/** Parses stored roster text; operators that don't load are reported and left out. */
export function parseOperators(text: string | null): LoadedOperators {
  if (text === null) return { operators: [], errors: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { operators: [], errors: ['the stored operators aren’t valid JSON'] };
  }
  const roster = OperatorRosterSchema.safeParse(raw);
  if (!roster.success) return { operators: [], errors: ['the stored operators aren’t a roster'] };
  const operators: Operator[] = [];
  const errors: string[] = [];
  roster.data.operators.forEach((o, i) => {
    const parsed = OperatorSchema.safeParse(migrateOperator(o));
    if (parsed.success) operators.push(parsed.data);
    else errors.push(`operator ${i + 1} couldn’t be read`);
  });
  return { operators, errors };
}

export function operatorsToText(operators: readonly Operator[]): string {
  return JSON.stringify({ kind: 'chrome-wastes-roster', operators });
}

/** A fresh id for a new operator: its name as a slug, numbered past any taken. */
export function operatorId(name: string, taken: readonly string[]): string {
  const base =
    name
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'operator';
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** A Hacker made before new ones started with a memory stick, with one (docs/rules-adaptation.md, Memory sticks). */
function withStick(o: Record<string, unknown>): Record<string, unknown> {
  const { edges, inventory } = o;
  if (!Array.isArray(edges) || !edges.includes('hacker') || !Array.isArray(inventory)) return o;
  if (inventory.some((i: { id?: unknown } | null) => i?.id === memoryStick.id)) return o;
  return { ...o, inventory: [...inventory, { kind: 'gear', id: memoryStick.id, quantity: 1 }] };
}

/** Brings an operator saved by an older version up to date: 1 had no cyber, 2 no drones, 3 no vehicles, 6 no magic flag. */
export function migrateOperator(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  let o = raw as Record<string, unknown>;
  if (o.version === 1) o = { ...o, version: 2, cyber: [], syndromes: [], alienation: 0 };
  if (o.version === 2) o = { ...o, version: 3, drones: [] };
  if (o.version === 3) o = { ...o, version: 4, vehicles: [] };
  if (o.version === 4)
    o = {
      ...o,
      version: 5,
      skillPoints: 0,
      skillCredit: {},
      boosts: 0,
      pendingFoci: 0,
      pendingEdges: 0,
    };
  if (o.version === 5) o = { ...o, version: 6, deck: null, programs: [], loaded: [] };
  if (o.version === 6) o = { ...o, version: 7, magic: false };
  if (o.version === 7) o = { ...o, version: 8, spells: [], prepared: [] };
  if (o.version === 8) o = { ...o, version: 9, designs: [] };
  if (o.version === 9) o = { ...o, version: 10, arts: [], artSkill: null, darkArts: [] };
  if (o.version === 10) o = { ...withStick(o), version: 11 };
  return o;
}
