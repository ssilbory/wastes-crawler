import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../../../src/game/cwn/combat/types.ts';
import { recordBlow } from '../../../src/game/cwn/combat/events.ts';
import { attackers, beatsOf, placeIn, shownAt, snapshot } from '../../../src/render/foot/beats.ts';
import { asShown } from '../../../src/render/foot/foot-view.ts';
import { battle, fighter, foe, knife, nth, weapon } from '../../game/cwn/combat/helpers.ts';
import { ground } from './setup.ts';

const e = (kind: BattleEvent['kind'], actor: string, target: string, amount = 0) => ({
  ...{ kind, actor, target, amount },
});

/** A turn already played: two foes on Mara, who went from 10 to 0, and a guard's shot. */
function turn() {
  const mara = fighter('mara', { name: 'Mara', band: 'close' });
  const one = foe('one', { name: 'Raider 1', weapons: [weapon()] });
  const two = foe('two', { name: 'Raider 2', band: 'close', weapons: [knife()] });
  const guard = fighter('guard', { name: 'Guard', kind: 'npc' });
  const b = battle([mara, one, two, guard]);
  b.events = [e('hit', 'mara', 'one', 1)];
  const before = snapshot(b);
  b.events.push(
    e('miss', 'guard', 'one'),
    e('hit', 'one', 'mara', 4),
    e('turned', 'one', 'mara'),
    e('hit', 'two', 'mara', 9),
    e('hit', 'ghost', 'mara', 9),
  );
  Object.assign(mara, { hp: 0, status: 'mortal', band: 'melee' });
  two.band = 'melee';
  b.combatants.push(foe('late'));
  return { b, before, beats: beatsOf(b, 1, before) };
}

describe('a turn told an attack at a time', () => {
  it('tells who did what, and who fell to it', () => {
    expect(turn().beats.map((x) => [x.how, x.float, x.hp, x.text])).toEqual([
      ['shot', 'miss', 10, 'Guard shoots at Raider 1 and misses.'],
      ['shot', '-4', 6, 'Raider 1 shoots Mara for 4.'],
      ['shot', 'no harm', 6, 'Raider 1 shoots Mara and does no harm.'],
      ['blow', '-9', 0, 'Raider 2 hits Mara for 9. Mara is mortally wounded.'],
    ]);
  });

  it('has words for blows that miss, glance off, and Shock', () => {
    const b = battle([
      fighter('a', { band: 'melee', weapons: [knife()] }),
      foe('b', { band: 'melee', hp: 4 }),
    ]);
    b.events = [e('miss', 'a', 'b'), e('turned', 'a', 'b'), e('shock', 'a', 'b', 2)];
    const beats = beatsOf(b, 0, new Map());
    expect(beats.map((x) => x.text)).toEqual([
      'a swings at b and misses.',
      'a hits b and does no harm.',
      'a misses b, but Shock still does 2.',
    ]);
    // With no record of before, it counts down from full.
    expect(beats.map((x) => x.hp)).toEqual([10, 10, 4]);
    expect(beatsOf(battle([]), 0, new Map())).toEqual([]);
  });

  it('holds everyone as they were until their moment', () => {
    const { b, before, beats } = turn();
    const at = (n: number) => shownAt(b, beats, n, before);
    expect(at(0).get('mara')).toMatchObject({ hp: 10, status: 'up' });
    expect(at(1).get('mara')).toMatchObject({ hp: 6, status: 'up' });
    expect(at(2).get('two')?.band).toBe('close');
    expect(at(3).get('two')?.band).toBe('melee');
    expect(at(3).get('mara')).toMatchObject({ hp: 0, status: 'mortal', band: 'close' });
    expect(at(3).has('late')).toBe(false);
  });

  it('shows them behind cover, and out of it, as they were when each blow landed', () => {
    const [a, one] = [fighter('a'), foe('one', { weapons: [weapon()] })];
    const b = battle([a, one], { ground: ground() });
    const before = snapshot(b);
    recordBlow(b, 'miss', one, a);
    one.spot = 'theirs';
    recordBlow(b, 'miss', a, one);
    delete one.spot;
    one.band = 'melee';
    recordBlow(b, 'miss', one, a);
    const beats = beatsOf(b, 0, before);
    const at = (n: number) => shownAt(b, beats, n, before).get('one');
    expect([0, 1, 2].map((n) => [at(n)?.band, at(n)?.spot])).toEqual([
      ['close', undefined],
      ['close', 'theirs'],
      ['melee', undefined],
    ]);
    const then = asShown(b, shownAt(b, beats, 1, before));
    expect(then.map((c) => c.spot)).toEqual([undefined, 'theirs']);
    expect(asShown(b)).toBe(b.combatants);
    one.status = 'dead';
    expect(asShown(b, shownAt(b, beats, 1, before))[1]?.spot).toBeUndefined();
  });

  it('keeps the foes’ plans as they were when each blow landed, on ground alone', () => {
    const [a, one] = [fighter('a'), foe('one')];
    const plans = { one: { kind: 'move' } } as const;
    const b = battle([a, one], { ground: ground(), plans });
    recordBlow(b, 'miss', one, a);
    b.plans = {};
    recordBlow(b, 'miss', one, a);
    expect(beatsOf(b, 0, snapshot(b)).map((x) => x.plans)).toEqual([plans, {}]);
    const bare = battle([a, one], { plans });
    recordBlow(bare, 'miss', one, a);
    expect(beatsOf(bare, 0, snapshot(bare))[0]?.plans).toBeUndefined();
  });

  it('tells held shots, gangs, and blows taken for a friend, with who is in what', () => {
    const [a, c] = [fighter('a'), fighter('c')];
    const t = foe('t', { hp: 90, band: 'close' });
    const b = battle([a, c, t], { ground: ground() });
    const before = snapshot(b);
    c.team = { hold: { weapon: 0, until: 't' } };
    t.markedBy = 'c';
    recordBlow(b, 'miss', a, t, 0, { gang: ['c'] });
    delete t.markedBy;
    delete c.team;
    recordBlow(b, 'miss', c, t, 0, { held: true });
    recordBlow(b, 'hit', t, a, 3, { ward: 'c' });
    const beats = beatsOf(b, 0, before);
    expect(beats.map((x) => [x.side, x.target, x.text])).toEqual([
      ['party', 't', 'a and c gang up. a shoots at t and misses.'],
      ['party', 't', 'c was waiting for this. c shoots at t and misses.'],
      ['enemy', 'a', 'a steps in front of c. t shoots a for 3.'],
    ]);
    const at = (n: number) => shownAt(b, beats, n, before);
    expect([at(0).get('c')?.team, at(0).get('t')?.markedBy]).toEqual([
      { hold: { weapon: 0, until: 't' } },
      'c',
    ]);
    expect([at(1).get('c')?.team, at(1).get('t')?.markedBy]).toEqual([undefined, undefined]);
  });

  it('counts each side’s attacks, and lists who makes them', () => {
    const { beats } = turn();
    expect(placeIn(beats, 0)).toEqual({ side: 'party', n: 1, of: 1 });
    expect(placeIn(beats, 2)).toEqual({ side: 'enemy', n: 2, of: 3 });
    const states = (at: number) => attackers(beats, at).map((a) => `${a.id} ${a.state}`);
    expect(states(0)).toEqual(['guard Acting']);
    expect(states(1)).toEqual(['one Acting', 'two Waiting']);
    expect(states(3)).toEqual(['one Done', 'two Acting']);
    expect(nth(beats, 3).side).toBe('enemy');
  });
});
