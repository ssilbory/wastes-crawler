// A Chrome Wastes fight on screen (Sam's ask, 2026-11-29): each side laid out by range band
// (docs/rules-adaptation.md, Chrome Wastes: Range bands), vehicles with their riders aboard
// (vendor/cwn-srd/ 2.4.8), everyone's hit points, and who in the crew still has actions.
import { hired } from '../game/cwn/combat/harm.ts';
import type { Battle, Combatant, Side } from '../game/cwn/combat/types.ts';
import { BANDS, type Band } from '../rules/cwn/bands.ts';
import { chaseArt, type ChaseArt } from './chase-art.ts';
import type { FigureArt } from './field-art.ts';

export type FieldArt = ChaseArt | FigureArt;

export interface FieldChip {
  id: string;
  name: string;
  side: Side;
  vehicle: boolean;
  art: FieldArt;
  hp: number;
  maxHp: number;
  /** Hit points left, 0 to 1. */
  health: number;
  /** Down, dead, fled, or wrecked: out of the fight. */
  out: boolean;
  /** Why it's out or hurting, such as "mortally wounded"; empty while it fights. */
  status: string;
  /** Short notes: driving, in cover, defending, Soak, and loaded guns. */
  tags: string[];
  /** Everything, in one line, for a tooltip and screen readers. */
  detail: string;
}

export interface FieldUnit {
  chip: FieldChip;
  /** Those aboard a vehicle (or riding inside anything else). */
  riders: FieldChip[];
}

export type FieldSide = Record<Band, FieldUnit[]>;

const STATUS: Record<Combatant['status'], string> = {
  up: '',
  mortal: 'mortally wounded',
  stable: 'stable',
  down: 'out cold',
  dead: 'dead',
  destroyed: 'destroyed',
  fled: 'fled',
  disabled: 'hacked offline',
};

const FIGURE: Record<Exclude<Combatant['kind'], 'vehicle'>, FigureArt> = {
  operator: 'crew',
  passenger: 'person',
  npc: 'person',
  drone: 'drone',
  machine: 'machine',
  spirit: 'spirit',
};

/** The vehicle models' sizes, to pick a silhouette by (data/cwn-srd/vehicles.json). */
export type VehicleSizes = readonly { id: string; size: string }[];

function artOf(c: Combatant, sizes: VehicleSizes): FieldArt {
  if (c.kind !== 'vehicle') {
    const mode = c.droneMove?.mode;
    if (mode === 'ground') return 'crawler';
    if (mode === 'fly') return 'drone';
    if (mode === 'swim') return 'submersible';
    return FIGURE[c.kind];
  }
  const model = sizes.find((v) => v.id === c.model);
  return model ? chaseArt(model) : 'car';
}

const loaded = (c: Combatant) =>
  c.weapons.filter((w) => w.loaded !== null).map((w) => `${w.name} ${w.loaded}/${w.magazine}`);

/** The old roster line: band, hit points, Soak, cover, the ride, Armor, guns, spare rounds. */
export function detailOf(b: Battle, c: Combatant): string {
  const ride = b.combatants.find((v) => v.id === c.aboard);
  return [
    c.name,
    c.band,
    `HP ${Math.max(0, c.hp)}/${c.maxHp}`,
    ...(c.soak > 0 ? [`Soak ${c.soak}`] : []),
    ...(c.cover ? ['in cover'] : []),
    ...(ride ? [`in ${ride.name}${c.driving ? ', driving' : ''}`] : []),
    ...(c.kind === 'vehicle' ? [`Armor ${c.armor}`] : []),
    ...loaded(c),
    ...(c.spareRounds !== null && c.kind === 'operator' ? [`${c.spareRounds} spare rounds`] : []),
    ...(STATUS[c.status] ? [STATUS[c.status]] : []),
  ].join(' · ');
}

export function chipOf(b: Battle, c: Combatant, sizes: VehicleSizes): FieldChip {
  const hp = Math.max(0, c.hp);
  return {
    id: c.id,
    name: c.name,
    side: c.side,
    vehicle: c.kind === 'vehicle',
    art: artOf(c, sizes),
    hp,
    maxHp: c.maxHp,
    health: c.maxHp > 0 ? hp / c.maxHp : 0,
    out: c.status !== 'up',
    status: STATUS[c.status],
    tags: [
      ...(c.kind === 'passenger' ? ['passenger'] : []),
      ...(hired(c) ? ['hired'] : []),
      ...(c.driving ? ['driving'] : []),
      ...(c.cover ? ['cover'] : []),
      ...(c.totalDefense ? ['defending'] : []),
      ...(c.soak > 0 ? [`Soak ${c.soak}`] : []),
      ...(c.kind === 'vehicle' ? [`Armor ${c.armor}`] : []),
      ...loaded(c),
    ],
    detail: detailOf(b, c),
  };
}

/** One side by band; whoever rides inside another is drawn in it, not on the ground. */
export function fieldSide(b: Battle, side: Side, sizes: VehicleSizes): FieldSide {
  const out = Object.fromEntries(BANDS.map((band) => [band, [] as FieldUnit[]])) as FieldSide;
  const all = b.combatants.filter((c) => c.side === side);
  const ids = new Set(b.combatants.map((c) => c.id));
  for (const c of all.filter((x) => x.aboard === null || !ids.has(x.aboard))) {
    out[c.band].push({
      chip: chipOf(b, c, sizes),
      riders: b.combatants.filter((r) => r.aboard === c.id).map((r) => chipOf(b, r, sizes)),
    });
  }
  return out;
}

/** How many of a side are out of the fight. */
export const outOf = (side: FieldSide): number =>
  BANDS.flatMap((band) => side[band].flatMap((u) => [u.chip, ...u.riders])).filter((c) => c.out)
    .length;

/** An operator of the crew who can still act, and what they have left this turn. */
export interface Actor {
  id: string;
  name: string;
  main: boolean;
  move: boolean;
  /** A Main action left, or a driver's stunt (2.4.8), whose Main goes to the wheel. */
  ready: boolean;
}

export function actorsOf(b: Battle): Actor[] {
  return b.combatants
    .filter((c) => c.side === 'party' && c.kind === 'operator' && c.status === 'up')
    .map((c) => ({
      id: c.id,
      name: c.name,
      main: !c.mainUsed,
      move: !c.moveUsed,
      ready: !c.mainUsed || (c.driving && !c.stunt),
    }));
}

/** Who acts: the one picked, while they're still up; else the first with something left to do. */
export function whoActs(b: Battle, picked: string | null): string | null {
  const actors = actorsOf(b);
  return (
    (actors.find((a) => a.id === picked) ?? actors.find((a) => a.ready) ?? actors[0])?.id ?? null
  );
}

/** After an action spends someone's Main: the next in the crew with something left, if any. */
export function nextActor(b: Battle, current: string): string | null {
  const actors = actorsOf(b);
  const at = actors.findIndex((a) => a.id === current);
  const order = [...actors.slice(at + 1), ...actors.slice(0, Math.max(0, at))];
  return order.find((a) => a.ready)?.id ?? null;
}

/** Hit points by combatant, to compare after an action. */
export const hpOf = (b: Battle): Record<string, number> =>
  Object.fromEntries(b.combatants.map((c) => [c.id, c.hp]));
