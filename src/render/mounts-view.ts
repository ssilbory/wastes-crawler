// The party's animals for the stable and the Mounts window (docs/rules-adaptation.md, Mounts): each
// one's hit points, load and rider, and who could ride it, in two groups. Pure.
import type { MountFigure } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import type { InventoryEntry } from '../game/character/items.ts';
import {
  load,
  mountCapacity,
  mountOf,
  mountType,
  riderOf,
  riderProblem,
} from '../game/world/mounts.ts';
import type { Mount, Npc, World } from '../game/world/types.ts';
import { hpLevel, type HpLevel } from './hp-level.ts';
import { gearLine, type GearLine } from './inventory-view.ts';
import { shownOrder } from './item-view.ts';
import { animalBar, type LoadBar } from './load-view.ts';

const ROLES = { riding: 'riding mount', war: 'war mount', pack: 'pack beast' } as const;

export interface AnimalView {
  id: string;
  name: string;
  /** The mount type's id, for its price. */
  type: string;
  role: (typeof ROLES)[keyof typeof ROLES];
  figure: MountFigure;
  hp: number;
  maxHp: number;
  /** Hit points left out of 100. */
  hpPercent: number;
  health: HpLevel;
  bar: LoadBar;
  /** What it carries, in the order an inventory shows it. */
  lines: GearLine[];
  /** Null for a pack beast, which is never ridden. */
  saddle: { rider: { id: string; name: string } | null } | null;
}

export interface AnimalGroup {
  title: 'Waits outside' | 'Goes underground';
  note: string;
  animals: AnimalView[];
}

export interface RiderChoice {
  id: string;
  name: string;
  /** In this saddle now. */
  riding: boolean;
  /** The other animal they ride now, which they would leave. */
  on: string | null;
  /** Why they can't, in the game's words. */
  problem: string | null;
}

function carriedLines(data: GameData, inventory: readonly InventoryEntry[]): GearLine[] {
  const stowed = inventory.map((e) => ({ ...e, location: 'stowed' as const }));
  return shownOrder(data, stowed, 'stowed').map((i) =>
    gearLine(data, stowed[i] as InventoryEntry, i),
  );
}

function animalView(w: World, data: GameData, a: Mount | Npc): AnimalView {
  const t = mountType(data, a.type);
  const mount = 'kind' in a ? null : a;
  const rider = mount && riderOf(w, mount);
  const hpPercent = (a.hp / a.maxHp) * 100;
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    role: ROLES[t.role],
    figure: t.figure,
    hp: a.hp,
    maxHp: a.maxHp,
    hpPercent,
    health: hpLevel(hpPercent),
    bar: animalBar(load(data, a), mount ? mountCapacity(w, data, mount) : t.loadUnridden),
    lines: carriedLines(data, a.inventory),
    saddle: mount && { rider: rider ? { id: rider.id, name: rider.character.name } : null },
  };
}

/** The party's animals: those that wait at a dungeon's entrance, then those that go down with it. */
export function animalGroups(w: World, data: GameData): AnimalGroup[] {
  const view = (a: Mount | Npc) => animalView(w, data, a);
  const groups: AnimalGroup[] = [
    {
      title: 'Waits outside',
      note: w.dungeon ? 'The mounts wait at the entrance.' : 'Stays above ground.',
      animals: w.mounts.map(view),
    },
    {
      title: 'Goes underground',
      note: 'Takes an NPC slot.',
      animals: w.npcs.filter((n) => n.kind === 'pack').map(view),
    },
  ];
  return groups.filter((g) => g.animals.length > 0);
}

/** Each living member as a rider for this mount, with what setRider would say. */
export function riderChoices(w: World, data: GameData, mountId: string): RiderChoice[] {
  return w.members
    .filter((m) => !m.dead)
    .map((m) => {
      const on = mountOf(w, m.id);
      const riding = on?.id === mountId;
      return {
        id: m.id,
        name: m.character.name,
        riding,
        on: on && !riding ? on.name : null,
        problem: riderProblem(w, data, mountId, m.id),
      };
    });
}
