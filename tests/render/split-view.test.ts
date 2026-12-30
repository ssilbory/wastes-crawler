import { describe, expect, it } from 'vitest';
import { passDay } from '../../src/game/cwn/wastes/day.ts';
import { readHandover, readRigNews } from '../../src/game/cwn/wastes/rig-news.ts';
import { parseWastesWorld, wastesWorldText } from '../../src/game/cwn/wastes/save.ts';
import { leaveView } from '../../src/render/wastes-split.ts';
import {
  absentNote,
  elsewhereNote,
  foesDo,
  handoverView,
  holdings,
  leaveNotes,
  leaveSummary,
  placeTag,
  rigFacts,
  rigFight,
  rigNews,
  rigReason,
  stayRows,
} from '../../src/render/split-view.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { withCaptive } from '../game/cwn/wastes/passenger-helpers.ts';
import { kept } from '../game/cwn/wastes/helpers.ts';
import {
  away,
  calm,
  crewOut,
  dice,
  fightTo,
  rough,
  splitCrew,
  thugs,
} from '../game/cwn/wastes/split-helpers.ts';

const facts = (...of: Parameters<typeof rigFacts>) =>
  Object.fromEntries(rigFacts(...of).map(({ name, text }) => [name, text]));
const noted = { uid: 'm1', item: 'x', identified: true, charges: null, linked: null };

describe('what the group being played holds', () => {
  it('is the rig’s stash together, the party’s own on foot, and the rig’s in a fight there', () => {
    const w = crewOut();
    w.crew.forEach((o, i) => (o.cash = 10 ** i));
    const { scrap } = w.stash;
    expect(holdings(calm, w)).toMatchObject({
      at: { col: 3, row: 2 },
      dayTitle: 'Eighths of the day left for driving',
      bullets: 90,
      scrap,
      cash: 111,
      fuel: expect.stringMatching(/^Fuel [\d.]+\/\d+ \+ 10\.0$/) as string,
      fuelTitle: 'Fuel in the tank, and in jerrycans',
    });
    splitCrew(['c'], { fuel: 2.5 }, w);
    w.position = { col: 1, row: 1 };
    expect(holdings(calm, w)).toEqual({
      at: { col: 1, row: 1 },
      dayTitle: 'Eighths of the day left for walking',
      bullets: 60,
      scrap: 0,
      cash: 11,
      fuel: 'Fuel 2.5 carried',
      fuelTitle: 'Fuel the party carries in jerrycans',
    });
    w.encounter = thugs('rig');
    expect(holdings(calm, w)).toMatchObject({
      at: { col: 3, row: 2 },
      dayTitle: 'Eighths of the day left for walking',
      bullets: 30,
      cash: 100,
    });
  });
});

describe('who is elsewhere', () => {
  it('is tagged, and named once for lists without them', () => {
    const w = crewOut();
    expect([placeTag(w, 'c'), absentNote(w), elsewhereNote(w, 'magic'), rigReason(w)]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    splitCrew(['c'], {}, w);
    expect([placeTag(w, 'a'), placeTag(w, 'c')]).toEqual([null, 'at the rig']);
    expect(absentNote(w)).toBe('With the rig, and not shown here: c.');
    expect(rigReason(w)).toBe('The rig is parked here: get back in first.');
    expect(elsewhereNote(w, 'paydata')).toBe('With the rig, and not shown here: c.');
    w.stash.magic = [noted];
    w.stash.paydata = [{ site: 'X', value: 5 }];
    expect(elsewhereNote(w, 'magic')).toBe(
      'With the rig, and not shown here: c. 1 magic item in the rig.',
    );
    expect(elsewhereNote(w, 'paydata')).toBe(
      'With the rig, and not shown here: c. 1 paydata in the rig.',
    );
    w.encounter = thugs('rig');
    away(w).finds.magic = [noted, noted];
    expect([placeTag(w, 'a'), placeTag(w, 'c')]).toEqual(['on foot', null]);
    expect(elsewhereNote(w, 'magic')).toBe(
      'Away on foot, and not shown here: a and b. 2 magic items with the party.',
    );
    w.crew.push(...['d', 'e'].map((id) => ({ ...nth(w.crew, 0), id, name: id })));
    expect(absentNote(w)).toBe('Away on foot, and not shown here: 4 operators.');
    // The rig alone still has what was left in it.
    const alone = splitCrew([]);
    expect(elsewhereNote(alone, 'magic')).toBeNull();
    alone.stash.magic = [noted];
    expect(elsewhereNote(alone, 'magic')).toBe('1 magic item in the rig.');
  });
});

describe('leaving the rig', () => {
  it('lists who can stay, sums up the choice, and warns whoever waits for a seat', () => {
    const w = crewOut();
    expect(stayRows(calm, w)[0]).toEqual({
      id: 'a',
      name: 'a',
      line: `HP ${w.crew[0]?.hp}/${w.crew[0]?.maxHp}`,
    });
    const view = leaveView(calm, w, { stay: ['c'] });
    expect(leaveNotes(calm, w, view)).toEqual(view.notes);
    expect(leaveSummary(view, 60, 0)).toBe('2 go, 1 stays · 60 bullets');
    // Fuel is taken in tenths, so the most offered is what the summary shows and what is taken.
    w.rig.spare = 1.25;
    const two = leaveView(calm, w, { stay: ['b', 'c'] });
    expect(two.fuel).toBe(1.2);
    expect(leaveSummary(two, 1, two.fuel)).toBe('1 goes, 2 stay · 1 bullet · 1.2 fuel');
    expect(leaveView(calm, w, { stay: ['c'], fuel: two.fuel }).problem).toBeNull();
    w.rig.spare = 10;
    expect(leaveView(calm, w, { stay: ['b', 'c'] }).fuel).toBe(calm.content.fuel.footUnits);
    w.freedCaptive = 'water-hauler';
    expect(leaveNotes(calm, w, view).at(-1)).toMatch(
      /is waiting on a seat, and will go their own way\.$/,
    );
  });
});

describe('news from the parked rig', () => {
  it('is its latest bad night, kept through quiet ones, until read', () => {
    const w = splitCrew(['c']);
    expect([rigNews(calm, crewOut()), rigNews(calm, w)]).toEqual([null, null]);
    passDay(calm, w, dice());
    expect(rigNews(calm, w)).toBeNull();
    passDay(rough, w, dice());
    const text = 'Unaffiliated Street Thug came at the rig in the night.';
    expect(rigNews(rough, w)).toEqual({ day: 3, text, read: false });
    away(w).rigEncounter = null;
    passDay(calm, w, dice());
    passDay(calm, w, dice());
    expect(rigNews(rough, w)).toEqual({ day: 3, text, read: false });
    expect(facts(rough, w)).toMatchObject({
      'Last night': 'A quiet night at the rig.',
      'Night before day 3': text,
    });
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
    readRigNews(w);
    expect(rigNews(rough, w)?.read).toBe(true);
    passDay(rough, w, dice());
    expect(rigNews(rough, w)).toMatchObject({ day: 6, read: false });
    const together = crewOut();
    readRigNews(together);
    expect(together.away).toBeNull();
  });
});

describe('the parked rig’s facts', () => {
  it('say where it is, how it fares, and who is there', () => {
    expect(rigFacts(calm, crewOut())).toEqual([]);
    const w = withCaptive(splitCrew(['c'], { fuel: 4 }));
    w.stash.scrap = 7;
    expect(facts(rough, w)).toMatchObject({
      Where: '3,2',
      'How far': 'Here',
      'Who is there': expect.stringMatching(
        /^c \(HP \d+\/\d+\), Captured water hauler \(HP \d+\)$/,
      ) as string,
      'In it': '30 bullets, 7 scrap',
      'Nights parked': '0',
      Foes: 'Come 1 night in 1',
      'Last night': 'Not parked overnight yet',
    });
    w.position = { col: 1, row: 1 };
    expect(facts(rough, w)['How far']).toBe('2 hexes, 1 day on foot');
    w.position = { col: 2, row: 2 };
    expect(facts(rough, w)['How far']).toBe('1 hex, 0.5 days on foot');
    const safe = crewOut();
    safe.position = { col: 1, row: 1 };
    splitCrew([], {}, safe);
    expect(facts(rough, safe)).toMatchObject({
      Where: 'The Gate (1,1)',
      Foes: 'None come here',
      'Who is there': 'No one',
    });
    // The lake has no way in.
    away(w).rigAt = { col: 4, row: 0 };
    expect(facts(rough, w)['How far']).toBe('No way there on foot.');
  });
});

describe('foes, and what they are at', () => {
  it('come at the rig, or at a party on foot', () => {
    const w = crewOut();
    const met = (patch: object) => {
      w.encounter = { ...thugs(), ...patch };
      return foesDo(w, false);
    };
    expect(met({})).toBe('come at the rig on foot.');
    expect(foesDo(w, true)).toBe('come at the rig in their vehicles.');
    expect(met({ ambush: 'surprised' })).toBe('hit the camp before anyone wakes.');
    expect(met({ ambush: 'spotted' })).toBe('creep up on the camp, but the crew saw them coming.');
    expect(met({ caught: true })).toBe('have the rig.');
    expect(met({ hostile: false })).toBe('watch the rig pass.');
    w.encounter = null;
    splitCrew(['c'], {}, w);
    expect(met({})).toBe('come at the party on foot.');
    expect(met({ hostile: false })).toBe('watch the party pass.');
  });

  it('fight whoever is at the parked rig, said before it starts', () => {
    const w = splitCrew(['b', 'c']);
    w.position = { col: 1, row: 1 };
    w.encounter = thugs();
    expect([rigFight(calm, w), rigFight(calm, crewOut())]).toEqual([null, null]);
    w.encounter = thugs('rig');
    expect(rigFight(calm, w)).toEqual({
      at: 'At the parked rig, 3,2',
      who: 'b and c are there to fight. The party is away on foot at The Gate (1,1).',
    });
    away(w).stayed = ['c'];
    expect(rigFight(calm, w)?.who).toMatch(/^c is there to fight\./);
    w.crew.push(...['d', 'e', 'f'].map((id) => ({ ...nth(w.crew, 0), id, name: id })));
    away(w).stayed = ['c', 'd', 'e', 'f'];
    expect(rigFight(calm, w)?.who).toMatch(/^4 of the crew are there to fight\./);
  });
});

describe('a party out in a kept vehicle', () => {
  const inCar = () => {
    const w = crewOut();
    w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 4, fault: false }), driver: 'b' }];
    return w;
  };

  it('shows the kept vehicles’ fuel with the rig’s, and the party’s car and cans away', () => {
    const w = inCar();
    expect(holdings(calm, w)).toMatchObject({
      fuel: expect.stringMatching(/^Fuel [\d.]+\/\d+ \+ 10\.0$/) as string,
      fuelTitle: 'Fuel in the rig’s tank, and in jerrycans; the kept vehicles’ tanks hold 4.0 more',
    });
    splitCrew(['a'], { fuel: 2, vehicle: 'vehicle-1' }, w);
    expect(holdings(calm, w)).toMatchObject({
      dayTitle: 'Eighths of the day left for driving',
      fuel: 'Fuel 4.0/5 + 2.0',
      fuelTitle: 'Fuel in the car’s tank, and in the party’s jerrycans',
    });
    w.encounter = thugs('rig');
    expect(rigFight(calm, w)?.who).toMatch(/The party is away in the car at /);
    expect([placeTag(w, 'b'), absentNote(w)]).toEqual([
      'with the party',
      'Out with the party, and not shown here: b and c.',
    ]);
  });

  it('offers the running vehicles when leaving, and tells what going in one means', () => {
    const w = inCar();
    w.fleet.push({ ...kept({ model: 'motorcycle', hp: 0, fuel: 0, fault: false }, 'vehicle-2') });
    const view = leaveView(calm, w, { stay: ['a'], vehicle: 'vehicle-1' });
    expect(view.vehicles).toEqual([{ uid: 'vehicle-1', name: 'Car' }]);
    expect(view.fuel).toBe(10);
    expect(view.notes.slice(0, 2)).toEqual([
      'In the car the party covers 8 highway hexes a day or 4 others, on its tank (4/5), then the fuel it takes, and fights from it and sleeps in it.',
      'Car seats 5, and if the party is beaten it is lost.',
    ]);
  });

  it('is lost with the party, as the handover tells', () => {
    const w = inCar();
    splitCrew(['c'], { vehicle: 'vehicle-1' }, w);
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect(handoverView(calm, w)?.lines.slice(0, 2)).toEqual([
      'No one who left in the car is alive.',
      'What the party carried is lost: 60 bullets and the car it went in.',
    ]);
  });
});

describe('play coming back to the rig', () => {
  it('is told once, with what a dead party carried', () => {
    const w = splitCrew(['c'], { fuel: 3 });
    expect(handoverView(calm, w)).toBeNull();
    away(w).finds.scrap = 4;
    away(w).finds.cargo = [{ job: 'j', item: 'a box' }];
    away(w).rigEncounter = thugs('rig');
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect(handoverView(calm, w)).toEqual({
      title: 'The party is lost',
      lines: [
        'No one who left on foot is alive.',
        'What the party carried is lost: 60 bullets, 4 scrap, 3 fuel, and a box.',
        'You play on from the rig at 3,2, with c.',
        'Foes are at the rig now.',
      ],
    });
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
    // A handover saved before it counted the party's other goods loses none of them.
    const saved = JSON.parse(wastesWorldText(w)) as { handover: Record<string, unknown> };
    const { brought, bullets, scrap, fuel, cargo } = saved.handover;
    const old = { ...saved, handover: { brought, bullets, scrap, fuel, cargo } };
    expect(parseWastesWorld(JSON.stringify(old))).toEqual(w);
    readHandover(w);
    expect(handoverView(calm, w)).toBeNull();
  });

  it('names those a beaten party’s rescuers brought in', () => {
    const w = splitCrew(['c'], { bullets: 0 });
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'down' });
    expect(handoverView(calm, w)).toEqual({
      title: 'The party was beaten',
      lines: [
        'Those at the rig spent a day bringing in b.',
        'The party carried nothing to lose.',
        'You play on from the rig at 3,2, with b and c.',
      ],
    });
  });

  it('counts every kind of goods the party lost, but what survivors keep', () => {
    const w = splitCrew(['c'], { bullets: 0 });
    const { finds } = away(w);
    Object.assign(finds, { components: 2, supplies: 1500, remoteLinks: 1 });
    finds.implants = [{ id: 'x' }, { id: 'y' }];
    finds.magic = ['a', 'b', null, null].map((linked, i) => ({ ...noted, uid: `m${i}`, linked }));
    finds.grimoires = [{ uid: 'g', spell: 's', studied: {} }];
    finds.parts = [
      { kind: 'weapon', id: 'rifle' },
      { kind: 'fitting', id: 'ram-plate' },
    ];
    finds.paydata = [
      { site: 's', value: 1, holder: 'b' },
      { site: 's', value: 2 },
    ];
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'down' });
    expect(handoverView(calm, w)?.lines[1]).toBe(
      'What the party carried is lost: 2 special components, $1,500 of cyber supplies, ' +
        '1 remote link kit, 2 removed implants, 3 magic items, 1 grimoire, 2 vehicle parts, and 1 paydata.',
    );
  });
});
