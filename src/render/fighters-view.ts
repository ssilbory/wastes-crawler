// Everyone in a fight as lists of rows: the Fighters window, which says in full what small cards on
// the field leave out, and the patients to tend once it is won. Read-only.
import { dyingOf, mendings, rescues, woundedOf, type Rescue } from '../game/combat/aftermath.ts';
import { describe } from '../game/combat/commands.ts';
import type { Battle, Combatant } from '../game/combat/types.ts';
import { MORTAL_ROUNDS } from '../rules/combat.ts';
import { conditions, rowNames, sideTitle } from './arena-view.ts';
import type { KnownFoe } from './bestiary-view.ts';
import type { Reach } from './fight-reach.ts';

export interface FighterRow {
  key: string;
  name: string;
  line: string;
  text: string[];
}

const REACH: Record<Reach, string> = { melee: 'in reach', ranged: 'in range' };
const hitPoints = (c: Combatant) => `HP ${Math.max(0, c.hp)}/${c.maxHp}`;

/** Everyone in the fight: those still to act this round in turn order, then the rest. */
export function fighterRows(
  b: Battle,
  reach: ReadonlyMap<string, Reach> | undefined,
  known: readonly KnownFoe[],
): FighterRow[] {
  const turn = (c: Combatant) => {
    const at = b.queue.indexOf(c.id);
    return at < 0 ? b.queue.length : at;
  };
  return [...b.combatants]
    .sort((x, y) => turn(x) - turn(y))
    .map((c) => {
      const tags = conditions(c);
      const struck = reach?.get(c.id);
      const stats = known.find((k) => k.id === c.monster)?.stats;
      const numbers = [hitPoints(c), `AC ${c.ac}`, ...(struck ? [REACH[struck]] : [])];
      const name = describe(c);
      const place = `${rowNames(b, c.side)[c.row]} · Slot ${c.column + 1}`;
      return {
        key: c.id,
        name,
        line: [name, place, ...numbers, ...tags].join(' · '),
        text: [
          `${sideTitle(b, c.side)} · ${place}`,
          numbers.join(', '),
          ...(tags.length > 0 ? [`Now: ${tags.join(', ')}`] : []),
          ...(stats ? [stats] : []),
        ],
      };
    });
}

export interface PatientRow {
  key: string;
  name: string;
  line: string;
  text: string;
  heals: Rescue[];
}

/** The dying, those with the least time first; else the wounded. Each with what could heal them. */
export function patientRows(b: Battle): { dying: boolean; patients: PatientRow[] } {
  const fallen = dyingOf(b);
  const dying = fallen.length > 0;
  const heals = dying ? rescues(b) : mendings(b);
  const patients = (dying ? fallen : woundedOf(b)).map((c) => {
    const left = MORTAL_ROUNDS - (b.round - c.fellRound);
    const state = dying
      ? `dying: ${left} round${left === 1 ? '' : 's'} left`
      : `${c.hp} of ${c.maxHp} HP`;
    return {
      key: c.id,
      name: c.name,
      line: `${c.name} · ${state}`,
      text: dying ? `${c.name} is ${state}.` : `${c.name}: ${state}`,
      heals: heals.filter((r) => r.target === c.id),
    };
  });
  return { dying, patients };
}
