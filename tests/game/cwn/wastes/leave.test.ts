import { describe, expect, it } from 'vitest';
import { captiveName, captiveOf } from '../../../../src/game/cwn/wastes/captives.ts';
import {
  evenShare,
  leaveProblem,
  leaveRig,
  rejoinProblem,
  rejoinRig,
} from '../../../../src/game/cwn/wastes/leave.ts';
import {
  elsewhere,
  needsRig,
  onFoot,
  party,
  present,
  rigCrew,
} from '../../../../src/game/cwn/wastes/party.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { away, calm, crewOut, dice, splitCrew, thugs } from './split-helpers.ts';

const ids = (crew: readonly { id: string }[]) => crew.map((o) => o.id);

describe('leaving the rig', () => {
  it('splits the crew, with an even share of the bullets for each who goes', () => {
    const w = splitCrew(['c']);
    expect([ids(party(w)), ids(rigCrew(w)), ids(present(w))]).toEqual([
      ['a', 'b'],
      ['c'],
      ['a', 'b'],
    ]);
    expect([away(w).bullets, w.stash.bullets, away(w).fuel, w.rig.spare]).toEqual([60, 30, 0, 10]);
    expect(away(w)).toMatchObject({ rigAt: { col: 3, row: 2 }, nights: 0, rigEncounter: null });
    expect(onFoot(w)).toBe(true);
    expect(w.log.at(-1)).toBe('The rig is parked at 3,2 with c. On foot with 60 bullets: a, b.');
  });

  it('can take any bullets and spare fuel, and leave no one behind', () => {
    const w = splitCrew([], { bullets: 5, fuel: 4 });
    expect([away(w).bullets, w.stash.bullets, away(w).fuel, w.rig.spare]).toEqual([5, 85, 4, 6]);
    expect(rigCrew(w)).toEqual([]);
    expect(w.log.at(-1)).toContain('with no one in it');
    const at = crewOut();
    at.position = { col: 1, row: 1 };
    expect(leaveRig(calm, at, { stay: [] })).toBeNull();
    expect(at.log.at(-1)).toContain('parked at The Gate');
  });

  it('says why the crew can’t leave', () => {
    const w = crewOut();
    expect(leaveProblem(calm, w, { stay: ['a', 'b', 'c'] })).toBe('someone has to go');
    expect(leaveProblem(calm, w, { stay: ['z'] })).toBe('no such operator');
    for (const bullets of [-1, 91, 1.5])
      expect(leaveProblem(calm, w, { stay: [], bullets })).toBe('take from 0 to 90 bullets');
    for (const fuel of [-1, 7, NaN])
      expect(leaveProblem(calm, w, { stay: [], fuel })).toBe('take from 0 to 6 fuel');
    expect(leaveProblem(calm, w, { stay: ['c'], fuel: 5 })).toBe('take from 0 to 4 fuel');
    expect(leaveProblem(calm, w, { stay: [], fuel: 6 })).toBeNull();
    expect(evenShare(w, ['a', 'b'])).toBe(30);
    w.encounter = thugs();
    expect(leaveRig(calm, w, { stay: [] })).toBe('deal with the encounter first');
    expect(leaveProblem(calm, splitCrew([]), { stay: [] })).toBe('the rig is already parked');
  });

  it('sends linked items and the files on a deck with their owners', () => {
    const w = crewOut();
    const item = (uid: string, linked: string | null) => ({
      uid,
      item: 'x',
      identified: true,
      linked,
      charges: null,
    });
    w.stash.magic = [item('magic-1', 'a'), item('magic-2', 'c'), item('magic-3', null)];
    w.stash.paydata = [
      { site: 's', value: 5, holder: 'b' },
      { site: 's', value: 6, holder: 'c' },
      { site: 's', value: 7 },
    ];
    splitCrew(['c'], {}, w);
    expect(away(w).finds.magic.map((m) => m.uid)).toEqual(['magic-1']);
    expect(w.stash.magic.map((m) => m.uid)).toEqual(['magic-2', 'magic-3']);
    expect(away(w).finds.paydata.map((d) => d.value)).toEqual([5]);
    expect(w.stash.paydata.map((d) => d.value)).toEqual([6, 7]);
  });

  it('sends a freed captive still waiting on a seat on their way', () => {
    const w = crewOut();
    w.freedCaptive = 'water-hauler';
    splitCrew([], {}, w);
    expect(w.freedCaptive).toBeNull();
    const name = captiveName(captiveOf(calm, 'water-hauler'));
    expect(w.log.at(-2)).toBe(`${name} thanks the crew and goes their own way.`);
  });
});

describe('who is where', () => {
  it('puts everyone in both groups while the crew is together', () => {
    const w = crewOut();
    expect([party(w).length, rigCrew(w).length, onFoot(w), needsRig(w)]).toEqual([
      3,
      3,
      false,
      null,
    ]);
    expect(elsewhere(w, 'a')).toBeNull();
  });

  it('plays those at the rig while their fight is on', () => {
    const w = splitCrew(['c']);
    expect(elsewhere(w, 'c')).toBe('c is with the rig');
    expect([elsewhere(w, 'a'), elsewhere(w, 'z')]).toEqual([null, null]);
    w.encounter = thugs('rig');
    expect(ids(present(w))).toEqual(['c']);
    expect(elsewhere(w, 'a')).toBe('a is away on foot');
  });
});

describe('getting back in the rig', () => {
  it('takes the party to the rig’s hex, and says where that is', () => {
    const w = splitCrew(['c']);
    expect(needsRig(w)).toBe('the rig is parked here: get back in first');
    w.position = { col: 2, row: 2 };
    expect(needsRig(w)).toBe('the rig is parked at 3,2: go back to it first');
    expect(rejoinRig(calm, w, dice())).toBe(needsRig(w));
    expect(rejoinProblem(crewOut())).toBe('the crew is with the rig');
    w.encounter = thugs();
    expect(rejoinProblem(w)).toBe('deal with the encounter first');
  });

  it('puts all the party carried into the rig', () => {
    const w = crewOut();
    const before = structuredClone(w);
    splitCrew(['c'], { fuel: 4 }, w);
    const { finds } = away(w);
    Object.assign(finds, { scrap: 3, components: 1, supplies: 20, remoteLinks: 1 });
    finds.cargo = [{ job: 'j', item: 'a box' }];
    finds.implants = [{ id: 'skinmod' }];
    finds.grimoires = [{ uid: 'grimoire-1', spell: 'blast', studied: {} }];
    finds.parts = [{ kind: 'weapon', id: 'rifle' }];
    before.stash.parts = [{ kind: 'fitting', id: 'ram-plate' }];
    w.stash.parts = [...before.stash.parts];
    expect(rejoinRig(calm, w, dice())).toBeNull();
    const { stash } = before;
    expect(w.away).toBeNull();
    expect(w.rig.spare).toBe(10);
    expect(w.stash).toEqual({
      ...stash,
      scrap: stash.scrap + 3,
      components: stash.components + 1,
      supplies: stash.supplies + 20,
      remoteLinks: stash.remoteLinks + 1,
      cargo: finds.cargo,
      implants: finds.implants,
      grimoires: finds.grimoires,
      parts: [...stash.parts, ...finds.parts],
    });
    expect(w.log.at(-1)).toBe('The party is back at the rig.');
  });
});

describe('a split crew’s save', () => {
  it('comes back as it was, and a fifth-version save has its crew together', () => {
    const w = splitCrew(['c']);
    away(w).rigEncounter = thugs('rig');
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    const now = crewOut();
    const old: Record<string, unknown> = { ...now, version: 5 };
    delete old.away;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: now });
  });
});
