import { describe, expect, it } from 'vitest';
import type { Intent } from '../../../src/game/cwn/combat/foe-intents.ts';
import { attackOdds } from '../../../src/game/cwn/combat/odds.ts';
import { recordBlow } from '../../../src/game/cwn/combat/events.ts';
import type { Combatant } from '../../../src/game/cwn/combat/types.ts';
import { floats } from '../../../src/render/fight-fx.ts';
import { beatsOf, hitsOf, placeIn, shownAt, snapshot } from '../../../src/render/foot/beats.ts';
import { rakeRows } from '../../../src/render/foot/foot-fire.ts';
import { rowForKey, shownRows } from '../../../src/render/foot/foot-list.ts';
import { crewMarks, foeChips } from '../../../src/render/foot/foot-marks.ts';
import { moreTabs } from '../../../src/render/foot/foot-more.ts';
import { planMarks, plansThen } from '../../../src/render/foot/foot-plans.ts';
import { teamShown } from '../../../src/render/foot/foot-team.ts';
import { asShown } from '../../../src/render/foot/foot-view.ts';
import { oddsText } from '../../../src/render/foot/odds-text.ts';
import { battle, fighter, foe, knife, nth, weapon } from '../../game/cwn/combat/helpers.ts';
import { ground, setup } from './setup.ts';

// Pinning and covering fire on the screen (docs/rules-adaptation.md, Chrome Wastes: Covering fire,
// Pin, and Foe plans).
const auto = weapon({
  ...{ id: 'auto', name: 'Automatic Rifle', suppress: 'braced', twoHanded: true },
  ...{ damage: { count: 2, sides: 8, modifier: 0 }, range: { normal: 100, max: 300 } },
});
const rifle = weapon({ burst: true, name: 'Rifle' });
const foeAt = (id: string) => ({ kind: 'foe', id }) as const;

function street(more: Combatant[] = [], patch: Partial<Combatant> = {}) {
  const made = setup({ spot: 'wall', weapons: [rifle, auto, knife()], ...patch }, {}, more);
  made.b.ground = ground();
  return made;
}

describe('the order to pin a foe', () => {
  it('is on the team line, with the chance the save fails', () => {
    const { b, c, t } = street();
    const row = shownRows(b, c, foeAt('t'), t, 0).find((r) => r.key === 'p');
    expect(row).toMatchObject({
      ...{ name: 'Pin', chance: '70%', uses: 'Main', team: true, why: null, odds: null },
      detail: '3 rounds, no damage; 70% it can’t move and has -2 to shoot next turn',
      action: { kind: 'pin', actor: 'c', weapon: 0, target: 't' },
    });
  });

  it('says why it can’t be done when its key is pressed', () => {
    const { b, c, t } = street();
    expect(shownRows(b, c, foeAt('t'), t, 1).some((r) => r.key === 'p')).toBe(false);
    expect(rowForKey(b, c, foeAt('t'), t, 1, 'p')?.why).toBe('it takes a gun that fires bursts');
  });
});

describe('the order to lay covering fire', () => {
  const crowd = () => [
    foe('u', { name: 'Raider 2', evasionSave: 10 }),
    foe('v', { name: 'Raider 3', evasionSave: 10 }),
    foe('w', { name: 'Raider 4', spot: 'theirs' }),
    foe('far', { name: 'Sniper', band: 'far' }),
  ];

  it('is numbered after a plain shot, with who is caught, each chance, and the damage', () => {
    const { b, c, t } = street(crowd());
    const rows = shownRows(b, c, foeAt('t'), t, 1);
    expect(rows.slice(0, 2).map((r) => r.name)).toEqual(['Shoot', 'Covering fire']);
    expect(rows[1]).toMatchObject({
      ...{ key: 'f', detail: 'close, 2 rounds', uses: 'Main', why: null },
      action: { kind: 'suppress', actor: 'c', weapon: 1, band: 'close' },
      odds: {
        ...{ hit: '45 to 70%', dice: '½ 2d8', range: '1 to 8' },
        notes: ['catches 3: 70% t, 45% Raider 2 and 3', 'safe in heavy cover: Raider 4'],
      },
    });
  });

  it('puts numbers in a row together', () => {
    const gang = [1, 2, 3, 4, 7].map((n) => foe(`g${n}`, { name: `Raider ${n}` }));
    const { b, c, t } = street(gang);
    t.name = 'Raider 9';
    expect(rakeRows(b, c, 'close', 1)[0]?.odds?.notes).toEqual([
      'catches 6: 70% Raider 9, 1 to 4 and 7',
    ]);
  });

  it('is in More for each band it can rake, and nowhere for other guns', () => {
    const { b, c, t } = street(crowd());
    const rakes = teamShown(b, c, t, 1).filter((r) => r.name === 'Covering fire');
    expect(rakes.map((r) => r.id)).toEqual(['rake:close', 'rake:far']);
    expect(moreTabs(b, c).map((x) => x.key)).toContain('team');
    expect(rakeRows(b, c, 'close', 0)).toEqual([]);
    delete b.ground;
    expect(rakeRows(b, c, 'close', 1)).toEqual([]);
  });

  it('has no odds where no one would be caught, and says why', () => {
    const { b, c } = street();
    expect(rakeRows(b, c, 'far', 1)).toMatchObject([{ odds: null, why: 'no one there' }]);
  });
});

describe('those pinned', () => {
  const names = (c: Combatant) => c.name;

  it('have a tag or a chip that says so, by whom', () => {
    const { b, c, t } = street();
    c.pinned = { by: 't' };
    t.pinned = { by: 'c' };
    expect(crewMarks(b, c, names)[0]).toEqual({
      ...{ icon: 'pinned', tag: 'Pinned', brief: 'Pinned' },
      words: 'Pinned down by t: can’t move, -2 to shoot',
    });
    expect(foeChips(b, t)).toEqual([
      { icon: 'pinned', count: 'Pinned', words: 'pinned down by c' },
    ]);
    t.pinned = { by: 'gone' };
    expect(foeChips(b, t)[0]?.words).toBe('pinned down');
  });

  it('have it in their odds', () => {
    const { b, c, t } = street([], { pinned: { by: 't' } });
    const odds = attackOdds(b, c, rifle, t);
    expect(oddsText(odds ? [odds] : [])?.notes).toContain('pinned down, -2 to hit');
  });
});

describe('the replay', () => {
  function raked() {
    const [a, c, d, g] = [fighter('a'), fighter('c'), fighter('d'), foe('g', { weapons: [auto] })];
    const b = battle([a, c, d, g], { ground: ground() });
    const before = snapshot(b);
    const rake = { no: 0, band: 'close' } as const;
    recordBlow(b, 'hit', g, a, 9, { rake });
    recordBlow(b, 'turned', g, c, 0, { rake });
    recordBlow(b, 'miss', g, d, 0, { rake });
    recordBlow(b, 'miss', g, a);
    Object.assign(a, { hp: 1 });
    return { b, before, beats: beatsOf(b, 0, before), d };
  }

  it('tells a rake as one beat, with everyone it hit', () => {
    const { b, beats, before } = raked();
    expect(beats).toHaveLength(2);
    expect(beats[0]).toMatchObject({
      ...{ actor: 'g', how: 'shot' },
      text: 'g rakes close range: a for 9. No harm to c. d gets down.',
    });
    expect(hitsOf(nth(beats, 0)).map((h) => [h.target, h.float, h.hp])).toEqual([
      ['a', '-9', 1],
      ['c', 'no harm', 10],
      ['d', 'miss', 10],
    ]);
    expect(placeIn(beats, 0)).toEqual({ side: 'enemy', n: 1, of: 2 });
    expect(shownAt(b, beats, 0, before).get('a')?.hp).toBe(1);
  });

  it('counts two rakes as two, and tells who fell', () => {
    const [a, c, g] = [fighter('a'), fighter('c'), foe('g')];
    const b = battle([a, c, g]);
    const before = snapshot(b);
    for (const no of [0, 2]) {
      recordBlow(b, 'miss', g, a, 0, { rake: { no, band: 'far' } });
      recordBlow(b, no ? 'hit' : 'miss', g, c, no * 5, { rake: { no, band: 'far' } });
    }
    Object.assign(c, { hp: 0, status: 'mortal' });
    expect(beatsOf(b, 0, before).map((x) => x.text)).toEqual([
      'g rakes far range. a and c get down.',
      'g rakes far range: c for 10. a gets down. c is mortally wounded.',
    ]);
  });

  it('only counts them when there are many', () => {
    const crew = ['a', 'c', 'd', 'e'].map((id) => fighter(id));
    const g = foe('g');
    const b = battle([...crew, g]);
    for (const t of crew)
      recordBlow(b, t.id === 'a' ? 'miss' : 'hit', g, t, 1, { rake: { no: 0, band: 'far' } });
    expect(beatsOf(b, 0, snapshot(b))[0]?.text).toBe('g rakes far range and hits 3 of 4.');
  });

  it('has nothing to say of harm when no one was hurt', () => {
    const [a, c, g] = [fighter('a'), fighter('c'), foe('g')];
    const b = battle([a, c, g]);
    for (const t of [a, c]) recordBlow(b, 'turned', g, t, 0, { rake: { no: 0, band: 'close' } });
    expect(beatsOf(b, 0, snapshot(b))[0]?.text).toBe('g rakes close range. No harm to a and c.');
  });

  it('tells a pin, and shows who is pinned from then until it ends', () => {
    const [a, g] = [fighter('a'), foe('g', { weapons: [rifle] })];
    const b = battle([a, g], { ground: ground() });
    const before = snapshot(b);
    recordBlow(b, 'miss', g, a, 0, { pin: false });
    a.pinned = { by: 'g' };
    recordBlow(b, 'turned', g, a, 0, { pin: true });
    delete a.pinned;
    recordBlow(b, 'miss', g, a);
    const beats = beatsOf(b, 0, before);
    expect(beats.slice(0, 2).map((x) => [x.float, x.text])).toEqual([
      ['miss', 'g fires a burst over a, who keeps moving.'],
      ['pinned', 'g pins a down.'],
    ]);
    const then = (n: number) => asShown(b, shownAt(b, beats, n, before))[0]?.pinned;
    expect([then(0), then(1), then(2)]).toEqual([undefined, { by: 'g' }, undefined]);
  });

  it('floats the same words when a fight is not told a beat at a time', () => {
    const e = { target: 't', amount: 0 };
    const events = [
      { ...e, kind: 'turned', pin: true },
      { ...e, target: 'u', kind: 'miss', pin: false },
    ] as const;
    const shown = floats({ events, combatants: [] }, 0, new Map());
    expect([...shown.values()].flat().map((f) => f.text)).toEqual(['pinned', 'miss']);
  });
});

describe('a foe’s plan to pin or rake', () => {
  const [mara, g] = [fighter('mara', { name: 'Mara Vale' }), foe('g', { weapons: [auto] })];
  const mark = (intent: Intent) =>
    planMarks(new Map([['g', { intent, spoiled: null }]]), [mara, g], (c) =>
      nth(c.name.split(' '), 0),
    ).get('g');

  it('names whom, or the band', () => {
    expect(mark({ kind: 'pin', weapon: 0, target: 'mara' })).toEqual({
      ...{ icon: 'pin', tag: 'Pinning Mara', brief: 'Mara', target: 'mara' },
      words: 'Pinning Mara Vale with Automatic Rifle',
    });
    expect(mark({ kind: 'suppress', weapon: 0, band: 'far' })).toEqual({
      ...{ icon: 'suppress', tag: 'Raking far', brief: 'Far', target: null },
      words: 'Covering fire at far range with Automatic Rifle',
    });
  });

  it('is off in the replay once the band is empty', () => {
    const plans = { g: { kind: 'suppress', weapon: 0, band: 'close' } } as const;
    const b = battle([mara, g], { ground: ground(), plans });
    const before = snapshot(b);
    recordBlow(b, 'miss', mara, g);
    mara.band = 'far';
    recordBlow(b, 'miss', mara, g);
    mara.band = 'close';
    const beats = beatsOf(b, 0, before);
    const meant = new Map([['g', { intent: plans.g, spoiled: null }]]);
    const spoiled = (n: number) =>
      plansThen(nth(beats, n), shownAt(b, beats, n, before), meant).get('g')?.spoiled;
    expect([spoiled(0), spoiled(1)]).toEqual([null, 'no one is there now']);
  });
});
