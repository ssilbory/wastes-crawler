import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { campView } from '../../src/render/camp-view.ts';
import { crewRows, crewSummary, hudEveryone, hudGuards } from '../../src/render/campaign-view.ts';
import { guardLine, guardNote, hireRows, wageText } from '../../src/render/guard-view.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { at } from '../game/cwn/jobs/helpers.ts';
import { CORP, ELITE, guardOf, withGuard } from '../game/cwn/wastes/guard-helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';
import { crewOf } from '../game/cwn/wastes/passenger-helpers.ts';
import { calm, splitCrew, thugs, crewOut } from '../game/cwn/wastes/split-helpers.ts';

const MUSCLE_STATS =
  'HP 5, Soak 2, AC 13 ranged, 10 melee, Trauma Target 6, Heavy Pistol +1 for 1d8, Club +1 for 1d4, Morale 7, save 15+, skill +1';

describe('guards for hire', () => {
  it('are each kind the town offers, with numbers, wage, and why not', () => {
    const w = at(crewOf(1), 'saltlick');
    w.stash.bullets = 120;
    const rows = hireRows(ctx, w);
    expect(rows.map((r) => [r.line, r.problem])).toEqual([
      ['Street muscle · $50 a day', null],
      ['Corp guard · $100 a day', null],
      ['Elite bodyguard · $500 a day', 'That’s $500, and the rig holds $120.'],
    ]);
    expect(rows[0]?.stats).toBe(MUSCLE_STATS);
    expect(hireRows(ctx, at(crewOf(1), 'transit-hub'))).toEqual([]);
    const npcs = ctx.data.npcs.map((n) => ({ ...n, skill: -1 }));
    const unskilled = { ...ctx, data: { ...ctx.data, npcs } };
    expect(hireRows(unskilled, w)[0]?.stats).toMatch(/, skill -1$/);
  });

  it('cost the crew its wage bill each day', () => {
    const w = crewOf(1);
    expect(wageText(ctx, w)).toBe('No guards are hired.');
    withGuard(w, 'g', { type: CORP });
    expect(wageText(ctx, w)).toBe(
      'Wages: $100 a day for 1 guard, paid each morning after living costs.',
    );
    withGuard(w, 'h', { type: ELITE });
    expect(wageText(ctx, w)).toMatch(/^Wages: \$600 a day for 2 guards,/);
  });
});

describe('a hired guard', () => {
  const guarded = (): WastesWorld => withGuard(crewOf(1), 'g', { hp: 3, type: CORP, strain: 2 });

  it('is a row of the crew with their type, wage, and post', () => {
    const w = guarded();
    const g = guardOf(w, 'g');
    expect(guardLine(ctx, w, g)).toBe('g, guard · 3/10 HP · Corp guard · $100 a day');
    expect(crewRows(ctx, w).map((r) => r.kind)).toEqual(['operator', 'guard']);
    const split = splitCrew(['g'], {}, withGuard(crewOut(), 'g'));
    expect(guardLine(calm, split, guardOf(split, 'g'))).toMatch(/ · at the rig$/);
  });

  it('is told of in full, and can be dismissed only outside an encounter', () => {
    const w = guarded();
    const g = guardOf(w, 'g');
    expect(guardNote(ctx, w, g)).toEqual({
      lines: [
        'Corp guard, hired at $100 a day.',
        'HP 3/10 · System Strain 2 of 10.',
        'Guards fight alongside the crew and the game plays them. They get no XP, loot, or gear, and do no camp jobs.',
      ],
      problem: null,
    });
    w.encounter = thugs();
    expect(guardNote(ctx, w, g).problem).toBe('Deal with the encounter first.');
    const split = splitCrew(['g'], {}, withGuard(crewOut(), 'g'));
    expect(guardNote(calm, split, guardOf(split, 'g')).lines[2]).toBe('With the rig.');
    const foot = splitCrew(['c'], {}, withGuard(crewOut(), 'g'));
    foot.encounter = thugs('rig');
    expect(guardNote(calm, foot, guardOf(foot, 'g')).lines[2]).toBe('Away on foot.');
  });

  it('is listed in the crew popup, hurt below half, with where they are', () => {
    const w = guarded();
    expect(hudGuards(ctx, w)).toEqual([
      { id: 'g', text: 'g 3/10, guard', hurt: true, place: null },
    ]);
    const split = splitCrew(['g'], {}, withGuard(crewOut(), 'g'));
    expect(hudGuards(calm, split)[0]).toMatchObject({
      text: 'g 5/5, guard, at the rig',
      hurt: false,
    });
  });

  it('is counted on the button that opens the crew popup, after the operators', () => {
    const w = guarded();
    w.crew = w.crew.map((o) => ({ ...o, hp: o.maxHp }));
    const everyone = hudEveryone(ctx, w);
    expect(everyone.map((m) => m.id)).toEqual([...w.crew.map((o) => o.id), 'g']);
    expect(crewSummary(everyone)).toBe(`Crew ${w.crew.length + 1}, 1 hurt`);
    const split = splitCrew(['g'], {}, withGuard(crewOut(), 'g'));
    split.encounter = thugs();
    expect(crewSummary(hudEveryone(calm, split))).toBe('Crew 4, 1 at the rig');
  });

  it('is among those camp first aid reaches, the most hurt first', () => {
    const w = guarded();
    w.crew = w.crew.map((o) => ({ ...o, hp: o.maxHp }));
    const first = 'Patching up goes to the most hurt first: g (3/10)';
    expect(campView(ctx, w).notes).toContain(`${first}.`);
    const o = nth(w.crew, 0);
    o.hp = o.maxHp - 1;
    expect(campView(ctx, w).notes).toContain(`${first}, ${o.name} (${o.hp}/${o.maxHp}).`);
    w.passengers = [];
    expect(campView(ctx, w).notes.join(' ')).not.toContain('g (3/10)');
  });
});
