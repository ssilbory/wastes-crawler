// The people a town deals with, a row each: the party and those who wait at the tavern, hirelings,
// and the healer's patients (docs/rules-adaptation.md, Towns in Phase 6a; Hirelings). Pure.
import type { RosterEntry } from '../game/character/roster.ts';
import type { GameData } from '../game/character/context.ts';
import { findDisease } from '../game/world/ailing.ts';
import { healListed } from '../game/world/services.ts';
import { inWorld } from '../game/world/tavern.ts';
import { priceHere } from '../game/world/town-prices.ts';
import type { Member, World } from '../game/world/types.ts';
import { shareText } from '../game/world/wording.ts';
import { rowKeys } from './row-keys.ts';
import { levelLine } from './town-view.ts';
import type { WindowRow } from './window-rows.ts';

export interface PersonRow extends WindowRow {
  /** With the party, or waiting at the tavern. */
  here: boolean;
  text: string;
}

/** Everyone in the world: those with the party first, then those at the tavern. */
export function personRows(w: World, data: GameData): PersonRow[] {
  const row =
    (here: boolean) =>
    (m: Member): PersonRow => {
      const { name } = m.character;
      const where = here ? 'in the party' : 'at the tavern';
      return {
        key: m.id,
        name,
        line: `${name} · ${m.dead ? `dead, ${where}` : where}`,
        here,
        text: `${levelLine(data, m.character)}${m.dead ? ' · dead' : ''}`,
      };
    };
  return [...w.members.map(row(true)), ...w.benched.map(row(false))];
}

export interface NewcomerRow extends WindowRow {
  entry: RosterEntry;
}

/** The roster's characters who aren't in the world yet. */
export const newcomerRows = (w: World, roster: readonly RosterEntry[]): NewcomerRow[] =>
  roster
    .filter((e) => !inWorld(w, e.character.id))
    .map((entry) => ({
      key: entry.id,
      name: entry.character.name,
      line: entry.character.name,
      entry,
    }));

/** A hireling to sign on, or a dead one's share owed to their kin at a place in the list. */
export interface HirelingRow extends WindowRow {
  owed: number | null;
  text: string;
}

/** The shares owed to the dead's kin, which settle first, then who can be hired. */
export function hirelingRows(w: World, data: GameData): HirelingRow[] {
  const keys = rowKeys(w.deadShares.map((d) => `owed ${d.name} ${d.owed}`));
  return [
    ...w.deadShares.map((d, i) => ({
      key: keys[i] as string,
      name: d.name,
      line: `${d.name}'s share: ${d.owed} crowns owed`,
      owed: i,
      text: `${d.name} died owed ${d.owed} crowns. Their kin are waiting. Refusing means no one here will sign on for a month.`,
    })),
    ...data.content.npcRules.hirelings.map((h) => {
      const text = `${shareText(h.share)}${h.role === 'fighter' ? '' : ` · ${h.role}, stays out of fights`}`;
      return { key: h.id, name: h.name, line: `${h.name} · ${text}`, owed: null, text };
    }),
  ];
}

/** What the healer can do for someone. */
export type Cure = 'heal' | 'frail' | 'poison' | 'disease';

export interface PatientRow extends WindowRow {
  cures: { cure: Cure; label: string; price: number }[];
  text: string;
}

/** How each of the party fares, and what the healer asks to put it right. */
export function patientRows(w: World, data: GameData): PatientRow[] {
  const rules = data.content.townRules.healer;
  return w.members.map((m) => {
    const { name, hp } = m.character;
    const text = m.dead
      ? 'dead'
      : [
          `HP ${hp.current}/${hp.max}`,
          m.frail && 'Frail',
          m.poisoned && 'Poisoned',
          m.disease && findDisease(data, m.disease.id).name,
        ]
          .filter(Boolean)
          .join(', ');
    const offers: [boolean, Cure, string, number][] = [
      [hp.current < hp.max, 'heal', 'Heal', healListed(data, m)],
      [m.frail, 'frail', 'Cure Frailty', rules.cureFrail],
      [Boolean(m.poisoned), 'poison', 'Cure poison', rules.curePoison],
      [Boolean(m.disease), 'disease', 'Cure disease', rules.cureDisease],
    ];
    return {
      key: m.id,
      name,
      line: `${name}: ${text}`,
      cures: m.dead
        ? []
        : offers.flatMap(([due, cure, label, listed]) =>
            due ? [{ cure, label, price: priceHere(w, data, listed) }] : [],
          ),
      text,
    };
  });
}
