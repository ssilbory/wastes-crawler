// Summoners' numbers (vendor/cwn-srd/ 6.2.1 Summoner Effort, 6.2.2 cyberware, 6.2.3.1 and 6.2.3.2
// summoning costs, 6.2.7 manifestations, 6.2.8 powers).
import type { CwnShock, SpiritForm, Trauma } from '../../data/schemas/cwn/index.ts';
import type { Dice } from '../../data/schemas/index.ts';
import { mageEffortMax } from './magic.ts';

/** 6.2.1 and 6.2.2: the higher of Con and Cha plus Summon, at least 1, less each implant's Strain. */
export const summonerEffortMax = (
  con: number,
  cha: number,
  summon: number,
  implantStrains: readonly number[],
): number => mageEffortMax(con, cha, summon, implantStrains);

/** 6.2.3.1 step 6: a power a point, less one, less Summon, at least 1. */
export const ritualCost = (powers: number, summon: number): number =>
  Math.max(1, powers - 1 - summon);

/** 6.2.3.2 step 6: a power a point, less Summon, at least 1; +1 for each earlier one this scene. */
export const immediateCost = (powers: number, summon: number, earlier: number): number =>
  Math.max(1, powers - summon) + earlier;

/** 6.2.8 Violent Will: its lethal Trauma, 1d8/x3. */
export const VIOLENT_TRAUMA: Trauma = { die: { count: 1, sides: 8, modifier: 0 }, rating: 3 };
/** 6.2.8 Hideous Talons: Shock that reaches any AC. */
export const ANY_AC = 99;

export interface SpiritAttack {
  name: string;
  melee: boolean;
  hit: number;
  damage: Dice;
  damageBonus: number;
  shock: CwnShock | null;
}

export interface SpiritStats {
  hitDice: number;
  hp: number;
  ac: number;
  /** Null with Flesh of Clay: no Traumatic Hits on it. */
  traumaTarget: number | null;
  save: number;
  physical: boolean;
  attacks: SpiritAttack[];
  /** Aura of Destruction's damage to those who strike it in melee. */
  aura: number | null;
}

/**
 * 6.2.7 and 6.2.8: a spirit's numbers from its form and powers, for a summoner of this level and
 * Summon skill. Only a Physical Form with Violent Will fights: hit dice +1 to hit, 1d10 plus half
 * its hit dice, Shock of half its hit dice against AC 15; at the summoner's 5th level it can also
 * strike at range (Talons and Aura only help its claws).
 */
export function spiritStats(
  form: SpiritForm,
  powers: readonly string[],
  level: number,
  summon: number,
): SpiritStats {
  const has = (p: string) => powers.includes(p);
  const hd = form.hitDice;
  const violent = form.kind === 'physical' && has('violent-will');
  const hit = hd + 1 + (has('spirit-of-war') ? summon : 0);
  const base = { count: 1, sides: 10, modifier: 0 };
  const half = Math.floor(hd / 2);
  const talons = has('hideous-talons') ? 2 : 0;
  const aura = has('aura-of-destruction') ? Math.ceil(hd / 2) : 0;
  const attacks: SpiritAttack[] = violent
    ? [
        {
          name: 'Claws',
          melee: true,
          hit,
          damage: base,
          damageBonus: half + talons + aura,
          shock: half + talons > 0 ? { damage: half + talons, maxAc: talons ? ANY_AC : 15 } : null,
        },
        ...(level >= 5
          ? [
              {
                name: 'Spirit bolt',
                melee: false,
                hit,
                damage: base,
                damageBonus: half,
                shock: null,
              },
            ]
          : []),
      ]
    : [];
  return {
    hitDice: hd,
    hp: form.hp + (has('namebearer') ? 2 * hd : 0),
    ac: form.ac,
    traumaTarget: has('flesh-of-clay') ? null : form.traumaTarget,
    save: form.save,
    physical: form.kind === 'physical',
    attacks,
    aura: has('aura-of-destruction') ? hd + 2 : null,
  };
}

/** 6.2.8 Curse and Favor: -2 and +2 to hit and damage, doubled from the 7th level. */
export const curseOrFavor = (level: number): number => (level >= 7 ? 4 : 2);
