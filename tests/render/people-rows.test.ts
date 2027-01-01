import { describe, expect, it } from 'vitest';
import { bench } from '../../src/game/world/tavern.ts';
import {
  hirelingRows,
  newcomerRows,
  patientRows,
  personRows,
} from '../../src/render/people-rows.ts';
import { data, member, starter, world } from '../game/world/helpers.ts';

const lines = (rows: { line: string }[]) => rows.map((r) => r.line);

describe('the town’s people (docs/rules-adaptation.md, Towns in Phase 6a; Hirelings)', () => {
  it('list the party, then who waits at the tavern', () => {
    const w = world();
    bench(w, data, member(w, 'Grukk').id);
    member(w, 'Lirael').dead = true;
    expect(lines(personRows(w, data))).toEqual([
      'Snag · in the party',
      'Lirael · dead, in the party',
      'Fizzwick · in the party',
      'Grukk · at the tavern',
    ]);
    expect(personRows(w, data).map((r) => r.here)).toEqual([true, true, true, false]);
    expect(personRows(w, data)[1]?.text).toBe('Level 1 · XP 0 of 3 · dead');
  });

  it('list only the roster’s characters not in the world yet', () => {
    const w = world();
    const entry = (id: string, character = starter('snag')) => ({
      id,
      character,
      defaultAction: 'auto' as const,
    });
    const fresh = { ...starter('snag'), id: 'char-0000beef', name: 'Ulf' };
    const rows = newcomerRows(w, [entry('a'), entry('b', fresh)]);
    expect(rows.map((r) => [r.key, r.line])).toEqual([['b', 'Ulf']]);
  });

  it('list shares owed to the dead’s kin before who can be hired', () => {
    const w = world();
    w.deadShares = [
      { name: 'Oda', owed: 4 },
      { name: 'Oda', owed: 4 },
    ];
    const rows = hirelingRows(w, data);
    expect(rows.slice(0, 2).map((r) => [r.key, r.owed])).toEqual([
      ['owed Oda 4 #1 of 2', 0],
      ['owed Oda 4 #2 of 2', 1],
    ]);
    expect(rows[0]?.text).toContain('Oda died owed 4 crowns. Their kin are waiting.');
    const hire = (id: string) => rows.find((r) => r.key === id);
    expect(hire('guard')).toMatchObject({ line: 'Guard · a quarter share', owed: null });
    expect(hire('porter')?.text).toContain('stays out of fights');
  });

  it('offer each patient only what ails them, and the dead nothing', () => {
    const w = world();
    const snag = member(w, 'Snag');
    snag.character.hp = { max: 9, current: 2 };
    Object.assign(snag, {
      frail: true,
      poisoned: true,
      disease: { id: data.content.ailments.diseases[0]?.id, days: 0 },
    });
    member(w, 'Lirael').dead = true;
    const rows = patientRows(w, data);
    expect(rows[0]?.line).toMatch(/^Snag: HP 2\/9, Frail, Poisoned, /);
    expect(rows[0]?.cures.map((c) => c.label)).toEqual([
      'Heal',
      'Cure Frailty',
      'Cure poison',
      'Cure disease',
    ]);
    expect(rows[1]?.cures).toEqual([]);
    expect(rows[2]).toMatchObject({ line: 'Lirael: dead', cures: [] });
  });
});
