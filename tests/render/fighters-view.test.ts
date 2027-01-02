import { describe, expect, it } from 'vitest';
import type { Battle } from '../../src/game/combat/types.ts';
import { fighterRows, patientRows } from '../../src/render/fighters-view.ts';
import { reachOf } from '../../src/render/fight-reach.ts';
import { standardBattle, who } from '../game/combat/helpers.ts';

const THUG = 'thug-or-militia';

describe('the Fighters window', () => {
  it('lists those still to act in turn order, then everyone else', () => {
    const b = standardBattle([[THUG, THUG]]);
    b.queue = ['foe-0-1', 'pc-2'];
    const rows = fighterRows(b, undefined, []);
    expect(rows).toHaveLength(b.combatants.length);
    expect(rows.slice(0, 3).map((r) => r.key)).toEqual(['foe-0-1', 'pc-2', 'pc-0']);
  });

  it('says in full what a small card leaves out', () => {
    const b = standardBattle([[THUG], [THUG]]);
    const thug = who(b, 'foe-0-0');
    thug.status = 'asleep';
    const known = [{ id: THUG, name: 'Thug or Militia', stats: 'HD 1, AC 13' }];
    const rows = fighterRows(b, reachOf(b, who(b, 'Snag')), known);
    const row = (id: string) => rows.find((r) => r.key === id);
    expect(row('foe-0-0')).toEqual({
      key: 'foe-0-0',
      name: 'Thug or Militia [1-1]',
      line: `Thug or Militia [1-1] · Front · Slot 1 · HP ${thug.hp}/${thug.maxHp} · AC ${thug.ac} · in reach · asleep`,
      text: [
        'The enemy · Front · Slot 1',
        `HP ${thug.hp}/${thug.maxHp}, AC ${thug.ac}, in reach`,
        'Now: asleep',
        'HD 1, AC 13',
      ],
    });
    expect(row('foe-1-0')?.line).toContain('in range');
    const snag = who(b, 'Snag');
    snag.hp = -2;
    expect(fighterRows(b, undefined, known).find((r) => r.key === snag.id)?.text).toEqual([
      'The party · Front · Slot 1',
      `HP 0/${snag.maxHp}, AC ${snag.ac}`,
    ]);
  });
});

describe('where a fighter stands', () => {
  it('names the row and slot of each of the party, as of the foes', () => {
    const b = standardBattle([[THUG], [THUG], [THUG, THUG]]);
    const rows = fighterRows(b, undefined, []);
    const place = (id: string) =>
      /· (\w+ · Slot \d)/.exec(rows.find((r) => r.key === id)?.line ?? '')?.[1];
    for (const c of b.combatants.filter((x) => x.side === 'party'))
      expect(place(c.id)).toBe(`${c.row === 0 ? 'Front' : 'Rear'} · Slot ${c.column + 1}`);
    expect(new Set(b.combatants.filter((c) => c.side === 'party').map((c) => c.row)).size).toBe(2);
    expect(['foe-0-0', 'foe-1-0', 'foe-2-1'].map(place)).toEqual([
      ...['Front · Slot 1', 'Second · Slot 1', 'Third · Slot 2'],
    ]);
  });
});

describe('the patients after a fight', () => {
  function won(): Battle {
    const b = standardBattle([[THUG]]);
    who(b, 'foe-0-0').status = 'dead';
    b.outcome = 'party';
    b.round = 6;
    Object.assign(who(b, 'Fizzwick').caster as object, {
      ...{ arts: ['merciful-healing'], effortMax: 5, canCast: true },
    });
    return b;
  }

  it('lists the dying with the time each has, least first, and what could save them', () => {
    const b = won();
    Object.assign(who(b, 'Snag'), { status: 'dying', fellRound: 6, hp: 0 });
    Object.assign(who(b, 'Grukk'), { status: 'dying', fellRound: 1, hp: 0 });
    const { dying, patients } = patientRows(b);
    expect(dying).toBe(true);
    expect(patients.map((p) => p.line)).toEqual([
      'Grukk · dying: 1 round left',
      'Snag · dying: 6 rounds left',
    ]);
    expect(patients[0]?.text).toBe('Grukk is dying: 1 round left.');
    expect(patients[0]?.heals.map((h) => h.target)).toEqual(['pc-1']);
  });

  it('lists the wounded once no one is dying', () => {
    const b = won();
    const grukk = who(b, 'Grukk');
    grukk.hp = 1;
    const { dying, patients } = patientRows(b);
    expect(dying).toBe(false);
    expect(patients).toMatchObject([
      {
        key: 'pc-1',
        line: `Grukk · 1 of ${grukk.maxHp} HP`,
        text: `Grukk: 1 of ${grukk.maxHp} HP`,
      },
    ]);
    expect(patients[0]?.heals.length).toBeGreaterThan(0);
  });
});
