import { describe, expect, it } from 'vitest';
import { loadCwnSrd } from '../../../src/data/cwn.ts';
import type { SpiritForm } from '../../../src/data/schemas/cwn/index.ts';
import {
  ANY_AC,
  curseOrFavor,
  immediateCost,
  ritualCost,
  spiritStats,
  summonerEffortMax,
} from '../../../src/rules/cwn/summoning.ts';

const forms = loadCwnSrd()['spirit-forms'];
const form = (id: string) => forms.find((f) => f.id === id) as SpiritForm;

// vendor/cwn-srd/ 6.2.1 to 6.2.8.
describe('summoning numbers', () => {
  it('give Effort from the better of Con and Cha plus Summon, less cyber (6.2.1, 6.2.2)', () => {
    expect(summonerEffortMax(1, 2, 1, [])).toBe(3);
    expect(summonerEffortMax(-1, -1, 0, [])).toBe(1);
    expect(summonerEffortMax(2, 0, 3, [2, 0, 0.5])).toBe(1);
  });

  it('cost a point a power, less Summon, less one more for a ritual (6.2.3.1, 6.2.3.2)', () => {
    expect(ritualCost(4, 1)).toBe(2);
    expect(ritualCost(0, 0)).toBe(1);
    expect(immediateCost(4, 1, 0)).toBe(3);
    expect(immediateCost(0, 2, 2)).toBe(3);
  });

  it('read Curse and Favor at 2, doubled from level 7', () => {
    expect([1, 6, 7].map(curseOrFavor)).toEqual([2, 2, 4]);
  });
});

describe('a spirit’s numbers (6.2.7, 6.2.8)', () => {
  it('come from its form; only a Physical Form with Violent Will fights', () => {
    expect(spiritStats(form('spirit-form-i'), ['violent-will'], 1, 0)).toEqual({
      hitDice: 1,
      hp: 5,
      ac: 10,
      traumaTarget: 6,
      save: 15,
      physical: false,
      attacks: [],
      aura: null,
    });
    expect(spiritStats(form('physical-form-i'), [], 1, 0).attacks).toEqual([]);
    expect(spiritStats(form('physical-form-i'), ['violent-will'], 1, 0).attacks).toEqual([
      {
        name: 'Claws',
        melee: true,
        hit: 2,
        damage: { count: 1, sides: 10, modifier: 0 },
        damageBonus: 0,
        shock: null,
      },
    ]);
  });

  it('strike at range from the 5th level, and grow with their powers', () => {
    const s = spiritStats(
      form('physical-form-ii'),
      [
        'violent-will',
        'spirit-of-war',
        'hideous-talons',
        'aura-of-destruction',
        'namebearer',
        'flesh-of-clay',
      ],
      5,
      2,
    );
    expect(s).toMatchObject({ hp: 28, traumaTarget: null, aura: 6 });
    expect(s.attacks).toEqual([
      {
        name: 'Claws',
        melee: true,
        hit: 7,
        damage: { count: 1, sides: 10, modifier: 0 },
        damageBonus: 6,
        shock: { damage: 4, maxAc: ANY_AC },
      },
      {
        name: 'Spirit bolt',
        melee: false,
        hit: 7,
        damage: { count: 1, sides: 10, modifier: 0 },
        damageBonus: 2,
        shock: null,
      },
    ]);
    expect(spiritStats(form('physical-form-ii'), ['violent-will'], 1, 0).attacks[0]?.shock).toEqual(
      {
        damage: 2,
        maxAc: 15,
      },
    );
  });
});
