import { describe, expect, it } from 'vitest';
import { passDay } from '../../src/game/cwn/wastes/day.ts';
import {
  groupsView,
  leaveView,
  parkedRig,
  rigNightText,
  tenthDown,
  tenths,
} from '../../src/render/wastes-split.ts';
import { withCaptive } from '../game/cwn/wastes/passenger-helpers.ts';
import {
  away,
  calm,
  crewOut,
  dice,
  rough,
  splitCrew,
  thugs,
} from '../game/cwn/wastes/split-helpers.ts';

describe('what leaving the rig offers', () => {
  it('names who goes and stays, what there is to take, and the risk', () => {
    const w = withCaptive(crewOut());
    expect(leaveView(rough, w, { stay: ['c'] })).toEqual({
      problem: null,
      going: ['a', 'b'],
      staying: ['c'],
      bullets: { share: 60, most: 90 },
      fuel: 10,
      notes: [
        'On foot a hex takes 4 eighths of a day, 2 hexes a day, and burns no fuel.',
        'A party on foot fights on foot, and rests only in a settlement or at a gate.',
        'Foes come at the rig 1 night in 1 here, and those who stay must fight them.',
        'Captured water hauler will wait with the rig.',
      ],
    });
  });

  it('warns of thieves with no one left, and not where the rig is safe', () => {
    const w = crewOut();
    expect(leaveView(rough, w, { stay: [] }).notes.at(-1)).toBe(
      'Foes come at the rig 1 night in 1 here, and with no one in it thieves take 100% of the spare fuel, 50% of the tank, 50% of the bullets, and 50% of the scrap. They never take the rig.',
    );
    w.position = { col: 1, row: 1 };
    expect(leaveView(rough, w, { stay: [] }).notes.at(-1)).toBe('The rig is safe parked here.');
    expect(leaveView(rough, w, { stay: ['a', 'b', 'c'] }).problem).toBe('someone has to go');
  });
});

describe('the parked rig', () => {
  it('says where it is, how far, and what it holds', () => {
    const w = splitCrew(['c']);
    w.position = { col: 1, row: 1 };
    expect(parkedRig(rough, w)).toMatchObject({
      at: { col: 3, row: 2 },
      where: '3,2',
      walk: { hexes: 2, days: 1 },
      spare: 10,
      nights: 0,
      odds: 1,
      problem: 'the rig is parked at 3,2: go back to it first',
    });
    expect(parkedRig(calm, crewOut())).toBeNull();
  });

  it('names the site it is parked at, where no foes come', () => {
    const w = crewOut();
    w.position = { col: 1, row: 1 };
    splitCrew([], {}, w);
    expect(parkedRig(rough, w)).toMatchObject({
      where: 'The Gate (1,1)',
      walk: { hexes: 0, days: 0 },
      odds: null,
      problem: null,
    });
  });
});

describe('who is where', () => {
  it('lists both groups and what each has, and which is played', () => {
    const w = withCaptive(splitCrew(['c'], { fuel: 4 }));
    const [foot, rig] = groupsView(calm, w);
    expect(foot).toMatchObject({ id: 'party', bullets: 60, scrap: 0, fuel: 4, playing: true });
    expect(foot?.people.map((p) => p.id)).toEqual(['a', 'b']);
    expect(rig).toMatchObject({ id: 'rig', bullets: 30, fuel: w.rig.fuel + 6, playing: false });
    expect(rig?.people.map((p) => p.name)).toEqual(['c', 'Captured water hauler']);
    w.encounter = thugs('rig');
    expect(groupsView(calm, w).map((g) => g.playing)).toEqual([false, true]);
    expect(groupsView(calm, crewOut())).toEqual([]);
  });
});

describe('the rig’s last night', () => {
  it('is told in words', () => {
    const w = splitCrew(['c']);
    expect([rigNightText(calm, crewOut()), rigNightText(calm, w)]).toEqual([null, null]);
    passDay(calm, w, dice());
    expect(rigNightText(calm, w)).toBe('A quiet night at the rig.');
    w.living.squatting = true;
    passDay(calm, w, dice());
    expect(rigNightText(calm, w)).toBe('Nothing came at the rig, but no one there rested.');
    passDay(rough, w, dice());
    expect(rigNightText(rough, w)).toBe('Unaffiliated Street Thug came at the rig in the night.');
    const bare = splitCrew([], { bullets: 0 });
    bare.rig.fuel = 9;
    bare.stash.scrap = 11;
    away(bare).lostRest = false;
    passDay(rough, bare, dice());
    expect(rigNightText(rough, bare)).toBe(
      'Thieves took 14.5 fuel, 45 bullets, and 5 scrap from the rig.',
    );
  });
});

describe('fuel in tenths', () => {
  it('is taken down to a tenth, never past what there is, and shown to the tenth', () => {
    expect([2.25, 2.2, 0, 0.09].map(tenthDown)).toEqual([2.2, 2.2, 0, 0]);
    expect(tenthDown(0.1 + 0.2)).toBe(0.3);
    expect(tenthDown(3 - 1e-15)).toBe(3 - 1e-15);
    expect([tenths(3 - 1e-15), tenths(0.1 + 0.2), tenths(2)]).toEqual(['3', '0.3', '2']);
  });
});
