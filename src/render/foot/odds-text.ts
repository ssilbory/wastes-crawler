// An attack's odds (src/game/cwn/combat/odds.ts) in the words the fight screen puts beside an
// order: the chance to hit, the damage, and whatever the numbers leave out.
import type { AttackOdds, OddsNote } from '../../game/cwn/combat/odds.ts';
import { diceText } from '../bestiary-view.ts';

export interface OddsText {
  /** "55%", or "40 to 55%" for guns that differ. */
  hit: string;
  /** "1d12+2". */
  dice: string;
  /** "3 to 14". */
  range: string;
  notes: string[];
}

export const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** A chance as a whole percent, never rounded up to certain or down to none. */
export function percent(chance: number): number {
  if (chance <= 0) return 0;
  return chance >= 1 ? 100 : Math.min(99, Math.max(1, Math.round(chance * 100)));
}

export const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

export const span = (min: number, max: number) => (min === max ? `${min}` : `${min} to ${max}`);

function noteText(n: OddsNote, shock: number): string {
  switch (n.kind) {
    case 'aura':
      return `its aura may deal you ${n.damage} first`;
    case 'shock-burst':
      return `Shock Burst adds ${diceText(n.damage)}${shock > 0 ? `, or ${n.shock} to a miss` : ''}`;
    case 'disrupt-save':
      return 'it may save against Disrupt';
    case 'half-damage':
      return 'bullets do half damage to it';
    case 'guarded':
      return `${n.by} would take a Traumatic Hit for it`;
    case 'shielded':
      return `${percent(n.chance)}% that ${n.by.join(' or ')} takes it instead`;
    case 'pinned':
      return `pinned down, ${n.hit} to hit`;
    case 'capped':
      return `help stops at ${n.most}`;
    case 'armor':
      return `Armor takes ${n.armor} off`;
  }
}

/** The odds of one order: a single attack, or one with each of a drone's guns that reach. */
export function oddsText(all: readonly AttackOdds[]): OddsText | null {
  const [first] = all;
  if (!first) return null;
  const hits = all.map((o) => percent(o.hit));
  const shock = all.reduce((n, o) => n + (o.hit < 1 ? o.shock : 0), 0);
  const [low, high] = [Math.min(...hits), Math.max(...hits)];
  return {
    hit: low === high ? `${low}%` : `${low} to ${high}%`,
    dice: all.flatMap((o) => o.damage.dice.map(diceText)).join(' + '),
    // One gun hitting is the least of it, and all of them the most.
    range: span(
      Math.min(...all.map((o) => o.damage.min)),
      all.reduce((n, o) => n + o.damage.max, 0),
    ),
    notes: [
      ...(shock > 0 ? [`miss still deals ${shock}`] : []),
      ...(first.headShot > 0 ? [`${percent(first.headShot)}% to kill outright`] : []),
      ...new Set(all.flatMap((o) => o.notes.map((n) => noteText(n, o.shock)))),
    ],
  };
}
