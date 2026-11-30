import { describe, expect, it } from 'vitest';
import { evaluateEdgesAndFoci, finalModifiers } from '../../../src/game/cwn/edges-foci.ts';
import { cwn, soldier } from './fixture.ts';

const scores = { str: 14, dex: 12, con: 11, int: 10, wis: 9, cha: 7 };
const low = { str: 7, dex: 9, con: 10, int: 10, wis: 9, cha: 7 };
const run = (patch: Parameters<typeof soldier>[0], s = scores, skills = {}) =>
  evaluateEdgesAndFoci(cwn, soldier(patch), skills, s);

describe('Edges (CWN 1.5.0 to 1.5.2)', () => {
  it('takes two Edges with their bonus skills', () => {
    const out = run({});
    expect(out.edges.state).toBe('ok');
    expect(out.skills).toMatchObject({ stab: 0, notice: 0 });
  });

  it('waits for two Edges and for open bonus skills', () => {
    expect(run({ edges: ['hard-to-kill'] }).edges.state).toBe('incomplete');
    expect(run({ skillPicks: {} }).edges.state).toBe('incomplete');
  });

  it('refuses unknown, magic, and repeated Edges, but allows Focused twice', () => {
    expect(run({ edges: ['nope', 'ghost'] }).edges.state).toBe('error');
    expect(run({ edges: ['spellcaster', 'ghost'] }).edges).toMatchObject({
      message: expect.stringMatching(/magic/),
    });
    expect(run({ edges: ['ghost', 'ghost'] }).edges.state).toBe('error');
    const focused = run({ edges: ['focused', 'focused'], foci: ['alert', 'deadeye', 'tinker'] });
    expect(focused).toMatchObject({ edges: { state: 'ok' }, focusSlots: 3, foci: { state: 'ok' } });
  });

  it('keeps the first problem when there are several', () => {
    expect(run({ edges: ['nope', 'spellcaster'] }).edges).toMatchObject({
      message: 'unknown Edge nope',
    });
    expect(run({ edges: ['nope', 'on-target'], skillPicks: {} }).edges.state).toBe('error');
    expect(run({ edges: ['on-target'], skillPicks: {} }).edges.state).toBe('incomplete');
    const foci = run({ edges: ['focused', 'ghost'], foci: ['nope', 'nada'] }).foci;
    expect(foci).toMatchObject({ message: 'unknown focus nope' });
    const waiting = run({ edges: ['focused', 'ghost'], foci: ['all-natural'] });
    expect(waiting.foci.state).toBe('incomplete');
  });

  it('reports a bad bonus-skill pick', () => {
    expect(run({ skillPicks: { 'edge-1-0': 'fix' } }).edges.state).toBe('error');
  });

  it('makes a Prodigy attribute 18 at +3, but never Constitution', () => {
    const out = run({ edges: ['prodigy', 'ghost'], prodigy: 'dex' });
    expect(out).toMatchObject({
      edges: { state: 'ok' },
      scores: { dex: 18 },
      modifiers: { dex: 3 },
    });
    expect(run({ edges: ['prodigy', 'ghost'], prodigy: null }).edges.state).toBe('incomplete');
    expect(run({ edges: ['prodigy', 'ghost'], prodigy: 'con' }).edges.state).toBe('error');
  });

  it('grants Voice of the People both levels of Pop Idol and its skill', () => {
    const out = run({ edges: ['voice-of-the-people', 'ghost'], foci: ['alert'] });
    expect(out.held).toContainEqual({ id: 'pop-idol', level: 2 });
    expect(out.skills).toMatchObject({ perform: 0 });
    const again = run({ edges: ['voice-of-the-people', 'ghost'], foci: ['pop-idol'] });
    expect(again.foci.state).toBe('error');
    const busy = run({ edges: ['voice-of-the-people', 'ghost'] }, scores, { perform: 1 });
    expect(busy.edges.state).toBe('incomplete');
  });

  it('allows a third Edge only under the Underdog Rule', () => {
    const three = { edges: ['hard-to-kill', 'on-target', 'ghost'] };
    expect(run(three).edges).toMatchObject({ message: expect.stringMatching(/Underdog/) });
    expect(run(three, low)).toMatchObject({ edges: { state: 'ok' }, underdogAllowed: true });
    expect(
      run(
        { edges: ['prodigy', 'ghost', 'face'], prodigy: 'str' },
        { str: 3, dex: 3, con: 3, int: 4, wis: 4, cha: 4 },
      ).edges,
    ).toMatchObject({
      message: expect.stringMatching(/Prodigy/),
    });
    expect(run({ edges: ['ghost', 'face', 'educated', 'wired'] }, low).edges.state).toBe('error');
    expect(evaluateEdgesAndFoci(cwn, soldier(three), {}, null).edges.state).toBe('incomplete');
  });
});

describe('Foci (CWN 1.6.0)', () => {
  it('waits for the focus picks and refuses too many', () => {
    expect(run({ foci: [] }).foci.state).toBe('incomplete');
    expect(run({ foci: ['alert', 'deadeye'] }).foci.state).toBe('error');
    expect(run({ foci: ['nope'] }).foci.state).toBe('error');
  });

  it('raises a repeated focus to level 2, granting skills only at level 1', () => {
    const out = run({ edges: ['focused', 'ghost'], foci: ['alert', 'alert'] });
    expect(out.held).toEqual([{ id: 'alert', level: 2 }]);
    expect(out.skills).toMatchObject({ notice: 0 });
    const single = run({ edges: ['focused', 'ghost'], foci: ['unregistered', 'unregistered'] });
    expect(single.foci.state).toBe('error');
  });

  it('waits for open focus skills and reports bad ones', () => {
    expect(run({ foci: ['specialist'] }).foci.state).toBe('incomplete');
    expect(
      run({ foci: ['specialist'], skillPicks: { ...soldier().skillPicks, 'focus-0-0': 'shoot' } })
        .foci.state,
    ).toBe('error');
  });

  it('gives All Natural its +1 modifier, and keeps it from Wired', () => {
    const picks = { ...soldier().skillPicks, 'focus-0-0': 'know' };
    const out = run({ foci: ['all-natural'], allNatural: 'str', skillPicks: picks });
    expect(out).toMatchObject({
      foci: { state: 'ok' },
      modifiers: { str: 2 },
      modifierBonuses: { str: 1 },
    });
    expect(run({ foci: ['all-natural'], skillPicks: picks }).foci.state).toBe('incomplete');
    const wired = run({
      edges: ['wired', 'ghost'],
      foci: ['all-natural'],
      allNatural: 'str',
      skillPicks: picks,
    });
    expect(wired.foci).toMatchObject({ message: expect.stringMatching(/Wired/) });
  });

  it('holds boosted modifiers to +3', () => {
    expect(finalModifiers({ ...scores, dex: 18 }, { dex: 2 }).dex).toBe(3);
  });
});
