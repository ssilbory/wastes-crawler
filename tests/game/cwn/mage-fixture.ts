import type { Operator } from '../../../src/data/schemas/cwn/index.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

export const FOUR = ['blast', 'stun', 'bless', 'heal-injury'];
export const mageChoices = (spells = FOUR) =>
  soldier({ magic: true, edges: ['spellcaster', 'on-target'], spells });

/** Rook as a Summoner: Summon-0, Summoner Effort 1. */
export function summoner(patch: Partial<Operator> = {}): Operator {
  const made = createOperator(
    cwn,
    rules,
    soldier({ magic: true, edges: ['summoner', 'on-target'] }),
    'sum',
    scriptedRng([4]),
  );
  if (!('operator' in made)) throw new Error(made.error);
  return { ...made.operator, ...patch };
}

export const gracedChoices = (arts: string[] = [], artSkill: string | null = null) =>
  soldier({ magic: true, edges: ['graced', 'on-target'], arts, artSkill });

/** Rook as one of the Graced, given these arts whatever they cost. */
export function graced(arts: string[] = [], patch: Partial<Operator> = {}): Operator {
  const made = createOperator(cwn, rules, gracedChoices(), 'grace', scriptedRng([4]));
  if (!('operator' in made)) throw new Error(made.error);
  return { ...made.operator, arts, ...patch };
}

/** Rook as one of the races (8f1), made with magic. */
export function ofRace(race: string, patch: Partial<Operator> = {}): Operator {
  const made = createOperator(
    cwn,
    rules,
    // Elves already learn Notice, which Alert would raise again; they pick other skills.
    soldier({
      magic: true,
      background: { id: race, mode: 'pick', picks: race === 'elf' ? [2, 3] : [1, 3] },
    }),
    race,
    scriptedRng([4]),
  );
  if (!('operator' in made)) throw new Error(made.error);
  return { ...made.operator, ...patch };
}

/** Rook as a Spellcaster: Cast-0, Effort 1, Blast prepared. */
export function mage(patch: Partial<Operator> = {}): Operator {
  const made = createOperator(cwn, rules, mageChoices(), 'mage', scriptedRng([4]));
  if (!('operator' in made)) throw new Error(made.error);
  return { ...made.operator, ...patch };
}
