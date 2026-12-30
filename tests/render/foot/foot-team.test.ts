import { describe, expect, it } from 'vitest';
import { act } from '../../../src/game/cwn/combat/actions.ts';
import type { Battle, Combatant } from '../../../src/game/cwn/combat/types.ts';
import { rowForKey, shownRows } from '../../../src/render/foot/foot-list.ts';
import { crewMarks, foeChips } from '../../../src/render/foot/foot-marks.ts';
import { moreTabs } from '../../../src/render/foot/foot-more.ts';
import { pressOn, stillPicked } from '../../../src/render/foot/foot-pick.ts';
import { gangRows, shieldRows, teamShown } from '../../../src/render/foot/foot-team.ts';
import { listed } from '../../../src/render/foot/odds-text.ts';
import { fighter, foe, knife, nth, weapon } from '../../game/cwn/combat/helpers.ts';
import { guard, spot } from '../../game/cwn/combat/team-helpers.ts';
import { at, SELF, setup } from './setup.ts';

const rng = { next: () => 0, int: (min: number) => min, state: () => [1, 2, 3, 4] as const };
const friend = (id: string) => ({ kind: 'friend', id }) as const;

/** An operator who can shield, a friend, and two foes, on foot. */
function team(patch: Partial<Combatant> = {}, ally: Partial<Combatant> = {}) {
  const made = setup(
    { weapons: [weapon()], ...guard(1), name: 'Rook', ...patch },
    { name: 'Raider 1' },
    [fighter('ally', { name: 'Ally', ...ally }), foe('u', { name: 'Raider 2' })],
  );
  made.b.ground = { place: 'street', spots: [spot('mine'), spot('wide', { room: 2 })] };
  const give = (a: Parameters<typeof act>[2]) => expect(act(made.b, rng, a)).toBeNull();
  return { ...made, ally: made.b.combatants.find((c) => c.id === 'ally') as Combatant, give };
}
const brief = (rows: readonly { key: string | null; name: string }[]) =>
  rows.map((r) => `${r.key ?? '-'} ${r.name}`);

describe('team moves in the list of orders', () => {
  it('come after the orders for a foe, on letters of their own', () => {
    const { b, c, t } = team();
    const rows = shownRows(b, c, at('t'), t, 0, 1);
    expect(brief(rows)).toEqual(['1 Shoot', 'g Gang up', 'k Mark', 'h Hold']);
    expect(rows.map((r) => r.team === true)).toEqual([false, true, true, true]);
    expect(rows.slice(1).map((r) => [r.detail, r.uses])).toEqual([
      ['Heavy Pistol; one attacks, +2 per helper', 'Main'],
      ['the next friend to shoot it has +1', 'Move'],
      ['Heavy Pistol, when it acts', 'Move + Main'],
    ]);
    delete b.ground;
    expect(brief(shownRows(b, c, at('t'), t, 0))).toEqual(['1 Shoot']);
    expect(teamShown(b, c, t, 0)).toEqual([]);
    expect(shieldRows(b, c)).toEqual([]);
  });

  it('say what a gang’s attack will be with them in it, and who makes it', () => {
    const { b, c, t, give } = team({}, { weapons: [weapon({ hit: 4 })] });
    const alone = parseInt(nth(shownRows(b, c, at('t'), t, 0), 0).odds?.hit ?? '', 10);
    give({ kind: 'gang-up', actor: 'ally', weapon: 0, target: 't' });
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(brief(rows)).toEqual(['1 Shoot', 'a Gang attack', 'g Join gang', 'k Mark', 'h Hold']);
    expect(rows[1]).toMatchObject({
      detail: 'Ally, Heavy Pistol, alone so far',
      uses: 'Free',
      action: { actor: 'ally' },
      odds: { hit: `${alone + 15}%`, notes: ['comes by itself as your turn ends'] },
    });
    expect(rows[2]).toMatchObject({
      detail: 'Heavy Pistol, with Ally; one attacks',
      odds: { hit: `${alone + 25}%`, dice: '1d8+1', range: '2 to 8', notes: ['help stops at 8'] },
    });
  });

  it('puts the gang’s attack first for whoever is in it, with a burst on 2', () => {
    const { b, c, t, give } = team({ weapons: [weapon({ burst: true })] });
    give({ kind: 'gang-up', actor: 'ally', weapon: 0, target: 't' });
    give({ kind: 'gang-up', actor: 'c', weapon: 0, target: 't' });
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(brief(rows)).toEqual(['a Gang attack', '2 Gang burst', 'k Mark']);
    expect(rows[1]?.detail).toBe('Rook, Heavy Pistol, with Ally');
    expect(rowForKey(b, c, at('t'), t, 0, '2')?.id).toBe('gang-burst');
    expect(rowForKey(b, c, SELF, t, 0, 'a')?.id).toBe('gang-attack');
    expect(gangRows(b, c, b.combatants.find((x) => x.id === 'u') as Combatant)).toEqual([]);
  });

  it('offers the friend most in need to shield, and a hold for anyone', () => {
    const { b, c, t, ally } = team({}, { hp: 3 });
    b.combatants.push(fighter('well', { name: 'Well' }));
    expect(brief(shownRows(b, c, SELF, t, 0)).slice(-2)).toEqual(['s Shield', 'h Hold']);
    const own = shownRows(b, c, SELF, t, 0).slice(-2);
    expect(own.map((r) => r.action)).toEqual([
      { kind: 'shield', actor: 'c', target: 'ally' },
      { kind: 'hold', actor: 'c', weapon: 0, target: null },
    ]);
    b.plans = { t: { kind: 'rush', target: 'well' } };
    expect(shieldRows(b, c)[0]?.detail).toMatch(
      /^takes blows for Well, 1 at most; \d+% to stop Raider 1$/,
    );
    expect(ally.status).toBe('up');
    c.skills = {};
    expect(brief(shownRows(b, c, SELF, t, 0)).slice(-1)).toEqual(['h Hold']);
  });

  it('tells what shielding costs, and which attacks it can’t stop', () => {
    const { b, c, t, ally } = team({ spot: 'mine' });
    t.weapons = [weapon()];
    b.plans = { t: { kind: 'shoot', target: 'ally', weapon: 0 } };
    expect(shieldRows(b, c)[0]?.detail).toBe('takes blows for Ally, 1 at most; leaves cover');
    c.shielding = { brawn: 0, gunfire: true };
    expect(shieldRows(b, c)[0]?.detail).toMatch(/^takes blows and shots for Ally, .*stop Raider 1/);
    ally.spot = 'wide';
    expect(shieldRows(b, c)[0]?.detail).not.toContain('leaves cover');
    b.plans = { t: { kind: 'move' }, u: { kind: 'reload', weapon: 0 }, gone: { kind: 'move' } };
    expect(shieldRows(b, c)[0]?.detail).not.toContain('to stop');
    b.plans = {
      t: { kind: 'magic', target: 'ally', does: { kind: 'banish', actor: 't', spirit: 'ally' } },
    };
    expect(shieldRows(b, c)[0]?.detail).not.toContain('to stop');
  });

  it('answers its keys whatever is picked', () => {
    const { b, c, t } = team();
    const key = (picked: Parameters<typeof rowForKey>[2], k: string) =>
      rowForKey(b, c, picked, t, 0, k)?.id;
    expect(['g', 'k', 'h'].map((k) => key(at('t'), k))).toEqual(['gang-up', 'mark', 'hold']);
    expect(['g', 'k', 'h', 's'].map((k) => key(SELF, k))).toEqual([
      ...['gang-up', 'mark', 'hold-near', 'shield:ally'],
    ]);
    expect(key(friend('ally'), 's')).toBe('shield:ally');
  });

  it('are all in More, in full, once there is one to make', () => {
    const { b, c, t, give } = team();
    expect(teamShown(b, c, t, 0).map((r) => [r.key, r.name])).toEqual([
      [null, 'Gang up'],
      [null, 'Mark'],
      [null, 'Hold for it'],
      [null, 'Hold for anyone'],
      [null, 'Shield'],
    ]);
    expect(teamShown(b, c, undefined, 0).map((r) => r.name)).toEqual(['Hold for anyone', 'Shield']);
    expect(moreTabs(b, c).map((x) => x.label)).toContain('Team');
    give({ kind: 'hold', actor: 'c', weapon: 0, target: null });
    expect(moreTabs(b, c).map((x) => x.label)).not.toContain('Team');
  });

  it('gives a row even with nothing in hand', () => {
    const { b, c, t } = team({ weapons: [] });
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(rows.filter((r) => r.team).map((r) => r.name)).toEqual(['Mark']);
    expect(rowForKey(b, c, at('t'), t, 0, 'g')).toMatchObject({ why: 'no such weapon' });
  });
});

describe('pressing a friend', () => {
  it('picks one they can shield, and has them act if not', () => {
    const { b, c, t, give } = team();
    expect(pressOn(b, c, 'ally')).toEqual(friend('ally'));
    expect(stillPicked(b, c, friend('ally'), t)).toEqual(friend('ally'));
    expect(brief(shownRows(b, c, friend('ally'), t, 0))).toEqual(['s Shield']);
    give({ kind: 'shield', actor: 'c', target: 'ally' });
    expect(pressOn(b, c, 'ally')).toEqual({ kind: 'act' });
  });
});

describe('team moves in force', () => {
  const names = (c: Combatant) => c.id.toUpperCase();
  const show = (b: Battle, id: string) => {
    const c = b.combatants.find((x) => x.id === id) as Combatant;
    return [...crewMarks(b, c, names), ...foeChips(b, c)].map((m) => [m.icon, m.words]);
  };

  it('are named on everyone in them', () => {
    const { b, c, ally, give } = team({}, guard(1));
    give({ kind: 'gang-up', actor: 'c', weapon: 0, target: 't' });
    expect(show(b, 'c')).toEqual([['gang', 'Gang on Raider 1']]);
    give({ kind: 'gang-up', actor: 'ally', weapon: 0, target: 't' });
    give({ kind: 'shield', actor: 'c', target: 'ally' });
    give({ kind: 'mark', actor: 'ally', target: 't' });
    expect(show(b, 'c')).toEqual([
      ['gang', 'Gang on Raider 1 with Ally'],
      ['shield', 'Shielding Ally'],
    ]);
    expect(show(b, 'ally')).toEqual([
      ['gang', 'Gang on Raider 1 with Rook'],
      ['shielded', 'Shielded by Rook'],
    ]);
    expect(show(b, 't')).toEqual([
      ['gang', 'gang of 2 on it: Rook and Ally'],
      ['marked', 'marked by Ally'],
    ]);
    expect(crewMarks(b, c, names)[1]).toMatchObject({ tag: 'Shielding ALLY', brief: 'ALLY' });
    c.status = 'mortal';
    expect([show(b, 'c'), show(b, 'ally').length]).toEqual([[], 1]);
    (b.combatants.find((x) => x.id === 't') as Combatant).status = 'dead';
    expect(show(b, 't')).toEqual([]);
    expect(ally.status).toBe('up');
  });

  it('say who holds, with what, and for what', () => {
    const { b, c, give } = team({}, { weapons: [knife()], band: 'melee' });
    nth(b.combatants, 3).weapons = [knife()];
    give({ kind: 'hold', actor: 'c', weapon: 0, target: 't' });
    give({ kind: 'hold', actor: 'ally', weapon: 0, target: null });
    expect(show(b, 'c')).toEqual([['hold', 'Holding for Raider 1 to act, with Heavy Pistol']]);
    expect(show(b, 'ally')).toEqual([['hold', 'Holding Knife for any foe who comes within reach']]);
    c.weapons = [knife()];
    expect(show(b, 'c')).toEqual([
      ['hold', 'Holding for Raider 1 to act within reach, with Knife'],
    ]);
    const ally = nth(b.combatants, 2);
    const tags = () => crewMarks(b, ally, names).map((m) => m.tag);
    expect(tags()).toEqual(['On guard']);
    ally.weapons = [weapon()];
    expect(tags()).toEqual(['Holding fire']);
  });

  it('says when a held blow is struck', () => {
    const { b, c, t } = team({ weapons: [knife()], band: 'melee' });
    t.weapons = [knife()];
    const holds = (picked: Parameters<typeof shownRows>[2]) =>
      shownRows(b, c, picked, t, 0).find((r) => r.name === 'Hold');
    expect(holds(at('t'))).toMatchObject({ detail: 'Knife, as it comes within reach', odds: null });
    expect(holds(SELF)?.detail).toBe('Knife, when a foe comes within reach');
    t.band = 'melee';
    expect(holds(at('t'))?.detail).toBe('Knife, when it acts');
    expect(holds(SELF)).toBeUndefined();
  });

  it('lists names as a sentence does', () => {
    expect([[], ['A'], ['A', 'B'], ['A', 'B', 'C']].map(listed)).toEqual([
      ...['', 'A', 'A and B', 'A, B and C'],
    ]);
  });
});
