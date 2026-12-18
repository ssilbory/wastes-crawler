import { describe, expect, it } from 'vitest';
import {
  handoverView,
  placeTag,
  rigFacts,
  rigFight,
  stayRows,
} from '../../src/render/split-view.ts';
import { CORP, withGuard } from '../game/cwn/wastes/guard-helpers.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import {
  away,
  calm,
  crewOut,
  fightTo,
  splitCrew,
  thugs,
} from '../game/cwn/wastes/split-helpers.ts';

describe('guards when play comes back to the rig', () => {
  it('are named as lost with a dead party, and among those the rig plays on with', () => {
    const w = splitCrew(
      ['c', 'r'],
      { bullets: 0 },
      withGuard(withGuard(crewOut(), 'g'), 'r', { type: CORP }),
    );
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect(handoverView(calm, w)?.lines).toEqual([
      'No one who left on foot is alive.',
      'Gone with the party: g.',
      'The party carried nothing to lose.',
      'You play on from the rig at 3,2, with c and r.',
    ]);
  });

  it('come in with a beaten party’s survivors', () => {
    const w = splitCrew(['c'], { bullets: 0 }, withGuard(crewOut(), 'g'));
    w.stash.bullets = 1000;
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'down', g: 'down' });
    expect(handoverView(calm, w)?.lines[0]).toBe(
      'Those at the rig spent a day bringing in b and g.',
    );
  });
});

describe('guards while the crew is split', () => {
  it('are rows of who stays, after the crew', () => {
    const w = withGuard(crewOut(), 'g', { hp: 3, type: CORP });
    expect(stayRows(calm, w).slice(-2)).toEqual([
      { id: 'c', name: 'c', line: expect.stringMatching(/^HP \d+\/\d+$/) as string },
      { id: 'g', name: 'g', line: 'Corp guard, HP 3/10' },
    ]);
  });

  it('are tagged with where they are, and named at the rig with their hit points', () => {
    const w = splitCrew(['c', 'g'], {}, withGuard(crewOut(), 'g', { hp: 3, type: CORP }));
    expect([placeTag(w, 'g'), placeTag(w, 'a')]).toEqual(['at the rig', null]);
    const who = rigFacts(calm, w).find((f) => f.name === 'Who is there')?.text;
    expect(who).toMatch(/^c \(HP \d+\/\d+\), g, guard \(HP 3\/10\)$/);
  });

  it('are among those there to fight at the rig, counted when there are many', () => {
    const w = splitCrew(['c', 'g'], {}, withGuard(withGuard(crewOut(), 'g'), 'h'));
    w.encounter = thugs('rig');
    expect(rigFight(calm, w)?.who).toMatch(/^c and g are there to fight\./);
    w.crew.push(...['d', 'e'].map((id) => ({ ...nth(w.crew, 0), id, name: id })));
    away(w).stayed = ['c', 'd', 'e'];
    expect(rigFight(calm, w)?.who).toMatch(/^3 of the crew and 1 guard are there to fight\./);
  });
});
