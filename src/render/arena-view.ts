// Read-only views of a battle for the arena UI: each side's slots with HP and conditions. Nothing
// here changes the battle.
import { describe } from '../game/combat/commands.ts';
import { canAct, flying, isUp } from '../game/combat/targeting.ts';
import { inSlot } from '../game/combat/mounted.ts';
import type { Battle, Combatant, Outcome, SideId } from '../game/combat/types.ts';
import { ROW_SLOTS } from '../rules/formation.ts';
import { hash01 } from './dungeon-quad.ts';
import { figureOf, type FigureView } from './figure-view.ts';

export interface SlotView {
  id: string;
  label: string;
  hp: number;
  maxHp: number;
  /** HP as a share of the maximum, 0–100. */
  hpPercent: number;
  ac: number;
  status: Combatant['status'];
  /** Short condition tags for display, such as "asleep" or "warded". */
  conditions: string[];
  /** Out of the fight for good: dead, fled, or enthralled. */
  gone: boolean;
  /** NPC fighting alongside the party, including companions and summons. */
  ally?: boolean;
  /** The war mount fighting from this slot under its rider (docs/rules-adaptation.md, Mounts). */
  mount?: SlotView;
  /** An advancing monster can share a place with a rooted one. */
  shared?: SlotView[];
  /** How it is drawn (src/render/figure-view.ts); set by sideView. */
  figure?: FigureView;
  idle?: { pose: 'hover' | 'breathe' | 'shift'; offset: number };
}

/** The field and picker use the same order for combatants sharing a space. */
export function slotFighters(slot: SlotView): SlotView[] {
  return [slot, ...(slot.mount ? [slot.mount] : []), ...(slot.shared ?? [])];
}

export interface SideView {
  side: SideId;
  /** The side's name as a heading, such as "The party". */
  title: string;
  /** Front row first; null marks an empty slot. */
  rows: (SlotView | null)[][];
  rowNames: string[];
  /** Two rows of four, whose fighters' names don't say where they stand. */
  formation: boolean;
}

const STATUS_TAGS: Partial<Record<Combatant['status'], string>> = {
  asleep: 'asleep',
  dying: 'dying',
  stable: 'stable',
  dead: 'dead',
  fled: 'fled',
  out: 'out of the fight',
};

export function conditions(c: Combatant): string[] {
  const tags: string[] = [];
  // Those who gave up rather than ran (Phase 19).
  const status = c.surrendered ? 'surrendered' : STATUS_TAGS[c.status];
  if (status) tags.push(status);
  if (c.frail) tags.push('frail');
  if (c.stunned) tags.push('stunned');
  if (c.blindRounds > 0) tags.push('blind');
  if (c.wardRounds > 0) tags.push('warded');
  if (c.totalDefense) tags.push('defending');
  if (c.instinctive) tags.push('on instinct');
  if (c.acBonus > 0) tags.push(`AC +${c.acBonus}`);
  if (c.heldRounds > 0) tags.push('paralyzed');
  if (c.rootedRounds > 0) tags.push('rooted');
  if (c.misted) tags.push('mist');
  if (c.sanctified) tags.push('sanctified');
  if (c.berserk) tags.push('mad');
  if (c.compelled > 0) tags.push('compelled');
  if (c.charm) tags.push('charmed');
  if (c.webbed > 0) tags.push('webbed');
  if (c.heldBy) tags.push('held in a hug');
  if (c.mergedWith) tags.push('merged');
  if (c.amber) tags.push('frozen in amber');
  if (c.fleet) tags.push('fleet');
  if (c.finalDeath) tags.push('final death');
  if (c.strain?.broken) tags.push('broken');
  return tags;
}

export function slotView(c: Combatant): SlotView {
  return {
    id: c.id,
    label: describe(c),
    hp: c.hp,
    maxHp: c.maxHp,
    hpPercent: c.maxHp > 0 ? Math.round((Math.max(0, c.hp) / c.maxHp) * 100) : 0,
    ac: c.ac,
    status: c.status,
    conditions: conditions(c),
    gone: c.status === 'dead' || c.status === 'fled' || c.status === 'out',
  };
}

function fighter(b: Battle, c: Combatant): SlotView {
  const figure = figureOf(b.data, c);
  const slot = { ...slotView(c), figure };
  if (
    b.outcome ||
    !canAct(c) ||
    c.stunned ||
    c.rootedRounds > 0 ||
    c.webbed > 0 ||
    c.heldBy !== null
  )
    return slot;
  const offset = Math.round(hash01(c.id + '/idle') * 4000);
  if (flying(c)) return { ...slot, idle: { pose: 'hover', offset } };
  if (
    figure.kind === 'person' ||
    c.tags.has('humanoid') ||
    figure.shape === 'giant' ||
    figure.shape === 'brute'
  )
    return { ...slot, idle: { pose: 'shift', offset } };
  if (
    (c.beast || figure.shape === 'beast' || figure.shape === 'great-beast') &&
    !c.tags.has('unliving')
  )
    return { ...slot, idle: { pose: 'breathe', offset } };
  return slot;
}

/**
 * A side's grid. The party formation is always two rows of four; monster rows show three rows as
 * wide as the widest one, so empty rows keep their place as the rows advance.
 */
export function sideView(b: Battle, side: SideId): SideView {
  const members = b.combatants.filter((c) => c.side === side);
  const formation = b.layout[side] === 'formation';
  const rowCount = formation ? 2 : 3;
  const width = formation ? ROW_SLOTS : Math.max(1, ...members.map((c) => c.column + 1));
  const rows = Array.from({ length: rowCount }, (_, row) =>
    Array.from({ length: width }, (_, column) => {
      // Fallen monsters keep their slot; a living one that advanced takes precedence.
      const here = members.filter((c) => c.row === row && c.column === column && inSlot(c));
      const standing = here.filter(isUp);
      const shown = standing[0] ?? here[0];
      if (!shown) return null;
      const slot = fighter(b, shown);
      if (standing.length > 1) slot.shared = standing.slice(1).map((c) => fighter(b, c));
      if (side === 'party' && formation && shown.kind === 'monster') slot.ally = true;
      const mount = members.find((c) => c.rider === shown.id);
      if (mount) {
        slot.mount = fighter(b, mount);
        if (
          shown.status === 'active' &&
          mount.status === 'active' &&
          slot.figure?.kind === 'person' &&
          slot.mount.figure?.kind === 'monster'
        )
          slot.figure.mount = slot.mount.figure.shape;
      }
      return slot;
    }),
  );
  return { side, title: sideTitle(b, side), rows, rowNames: rowNames(b, side), formation };
}

/** What each of a side's rows is called, front first. */
export const rowNames = (b: Battle, side: SideId): string[] =>
  b.layout[side] === 'formation' ? ['Front', 'Rear'] : ['Front', 'Second', 'Third'];

const capitalize = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

/** A side's name as a heading, such as "The party". */
export const sideTitle = (b: Battle, side: SideId) => capitalize(b.sideNames[side]);

/** Both sides' headings. */
export const sideTitles = (b: Battle): Record<SideId, string> => ({
  party: sideTitle(b, 'party'),
  enemy: sideTitle(b, 'enemy'),
});

/** A headline for a finished battle. */
export function outcomeText(b: Battle, outcome: Outcome): string {
  if (b.escaped) return `${capitalize(b.sideNames.party)} escapes behind the Invincible Citadel.`;
  return outcome === 'draw' ? 'The fight is a draw.' : `${capitalize(b.sideNames[outcome])} wins.`;
}

export const roundsText = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`;
