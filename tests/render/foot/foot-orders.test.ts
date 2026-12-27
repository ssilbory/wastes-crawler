import { describe, expect, it } from 'vitest';
import type { Combatant } from '../../../src/game/cwn/combat/types.ts';
import { handIndex, handsOf } from '../../../src/render/foot/foot-hands.ts';
import { rowForKey, shownRows } from '../../../src/render/foot/foot-list.ts';
import { selfRows } from '../../../src/render/foot/foot-moves.ts';
import {
  foeRows,
  FOOT_KEYS,
  reasonText,
  type OrderRow,
} from '../../../src/render/foot/foot-orders.ts';
import { fighter, knife, nth, weapon } from '../../game/cwn/combat/helpers.ts';
import { at, rifle, SELF, setup } from './setup.ts';

const brief = (rows: readonly OrderRow[]) => rows.map((r) => `${r.key ?? '-'} ${r.name}`);
describe('orders on a foe', () => {
  it('shoots, fires a burst, and rushes with the melee weapon worth most', () => {
    const { b, c, t } = setup();
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(rows.map((r) => [r.key, r.name, r.detail, r.uses])).toEqual([
      ['1', 'Shoot', 'Rifle', 'Main'],
      ['2', 'Burst', 'Rifle, 3 rounds', 'Main'],
      ['3', 'Rush', 'Sword', 'Move + Main'],
    ]);
    expect(rows.every((r) => r.odds && r.why === null)).toBe(true);
    expect(rows[2]?.odds?.notes).toEqual(['miss still deals 1']);
    // The one in hand, if it is a melee weapon.
    expect(nth(foeRows(b, c, t, 1), 1).detail).toBe('Knife');
  });

  it('strikes in melee, with the gun’s row gone but every key where it was', () => {
    const { b, c, t } = setup({ band: 'melee' }, { band: 'melee' });
    expect(brief(shownRows(b, c, at('t'), t, 0))).toEqual(['3 Strike']);
    // A blade in hand needs no second strike.
    expect(brief(shownRows(b, c, at('t'), t, 2))).toEqual(['1 Strike']);
  });

  it('offers a reload once the gun in hand is empty', () => {
    const empty = { ...rifle, loaded: 0 };
    const { b, c, t } = setup({ weapons: [empty] });
    expect(shownRows(b, c, at('t'), t, 0).map((r) => [r.key, r.name, r.detail, r.uses])).toEqual([
      ['r', 'Reload', 'Rifle 0/6', 'Main'],
    ]);
    const quick = { ...empty, quickReload: true };
    expect(nth(foeRows(b, { ...c, weapons: [quick] }, t, 0), 2).uses).toBe('Move');
    const handy = { ...c, weapons: [quick], skills: { shoot: 1 } };
    expect(nth(foeRows(b, handy, t, 0), 2).uses).toBe('Free');
  });

  it('sends drones and held machines, the first on key 4', () => {
    const drones = [
      fighter('d1', { kind: 'drone', pilot: 'c', name: "Rook's Roach" }),
      fighter('d2', { kind: 'drone', pilot: 'c', name: "Rook's Pitbull", weapons: [rifle, rifle] }),
      fighter('d3', { kind: 'drone', pilot: 'c', hijackedBy: 'x' }),
      fighter('m', { kind: 'machine', hijackedBy: 'c', name: 'Feral Roach', weapons: [knife()] }),
    ];
    const { b, c, t } = setup({ weapons: [rifle] }, {}, drones);
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(brief(rows)).toEqual(['1 Shoot', '2 Burst', '4 Send Roach', '- Send Pitbull']);
    expect(nth(rows, 3).detail).toBe('Rifle, Rifle');
    expect(shownRows(b, c, at('t'), t, 0, 3)).toHaveLength(3);
    // One whose gun can't reach says what it has.
    expect(foeRows(b, c, t, 0).at(-1)).toMatchObject({
      name: 'Send Feral Roach',
      detail: 'Knife',
      odds: null,
      action: { kind: 'command' },
    });
  });

  it('has nothing to give without a weapon, and shows the moves', () => {
    const { b, c, t } = setup({ weapons: [] });
    expect(brief(shownRows(b, c, at('t'), t, 0))).toEqual([
      ...['5 Move in', '6 Move back', '7 Take cover', '8 Total defense'],
    ]);
  });
});

describe('orders of the operator’s own', () => {
  it('lists moves and defenses, with what each spends', () => {
    const { b, c, t } = setup();
    expect(brief(shownRows(b, c, SELF, t, 0))).toEqual([
      ...['5 Move in', '6 Move back', '7 Take cover', '8 Total defense'],
    ]);
    expect(nth(selfRows(b, { ...c, moveUsed: true }), 0).uses).toBe('Main');
    expect(selfRows(b, { ...c, band: 'far' }).map((r) => r.detail)).toContain('to close range');
  });

  it('withdraws when engaged, and warns of moving back without it', () => {
    const { b, c, t } = setup({ band: 'melee' }, { band: 'melee' });
    const rows = shownRows(b, c, SELF, t, 0);
    expect(brief(rows)).toEqual(['6 Move back', '8 Total defense', '9 Withdraw']);
    expect(nth(rows, 0).detail).toBe('foes in melee strike as you go');
    c.withdrawn = true;
    expect(nth(selfRows(b, c), 1).detail).toBe('to close range');
  });

  it('says why when nothing asked for can be done', () => {
    const { b, c, t } = setup({ mainUsed: true });
    const rows = shownRows(b, c, at('t'), t, 0);
    expect(rows.map((r) => [r.name, r.why])).toEqual([
      ['Shoot', 'the Main action is spent'],
      ['Move in', null],
      ['Move back', null],
      ['Take cover', null],
    ]);
    c.moveUsed = true;
    expect(shownRows(b, c, SELF, t, 0).map((r) => r.why)).toEqual(['no action left to move with']);
    expect(reasonText('no action left')).toBe('No action left.');
  });
});

describe('orders for a friend', () => {
  const dying = () => fighter('d', { name: 'Dee', status: 'mortal' });
  const drone = () => fighter('r', { kind: 'drone', pilot: 'c', name: 'Roach' });

  it('offers the dying first aid, and moves a drone', () => {
    const { b, c, t } = setup({}, {}, [dying(), drone(), fighter('x')]);
    const pick = (id: string) => brief(shownRows(b, c, { kind: 'friend', id }, t, 0));
    expect(pick('d')).toEqual(['0 First aid']);
    expect(pick('r')).toEqual(['- Roach: move in', '- Roach: move back']);
    expect(pick('x')).toHaveLength(4);
  });
});

describe('an order’s key', () => {
  it('gives it whatever list shows', () => {
    const dying = [fighter('d1', { status: 'mortal' }), fighter('d2', { status: 'mortal' })];
    const { b, c, t } = setup({ weapons: [{ ...rifle, loaded: 0 }] }, {}, dying);
    const by = (key: string, picked: Parameters<typeof rowForKey>[2] = SELF) =>
      rowForKey(b, c, picked, t, 0, key)?.action;
    expect(by(FOOT_KEYS.shoot)).toMatchObject({ kind: 'attack' });
    expect(by(FOOT_KEYS.cover, at('t'))).toMatchObject({ kind: 'cover' });
    expect(by(FOOT_KEYS.reload)).toMatchObject({ kind: 'reload' });
    expect(by(FOOT_KEYS.aid)).toMatchObject({ target: 'd1' });
    expect(by(FOOT_KEYS.aid, { kind: 'friend', id: 'd2' })).toMatchObject({ target: 'd2' });
    expect(by(FOOT_KEYS.drone)).toBeUndefined();
    expect(rowForKey(b, c, SELF, undefined, 0, FOOT_KEYS.shoot)).toBeUndefined();
  });
});

describe('R', () => {
  const reload = (loaded: number, actor: Partial<Combatant> = {}) => {
    const { b, c, t } = setup({ weapons: [{ ...rifle, loaded }], ...actor });
    return {
      row: rowForKey(b, c, at('t'), t, 0, FOOT_KEYS.reload),
      shown: shownRows(b, c, at('t'), t, 0),
    };
  };

  it('reloads the gun in hand before it is empty, though only an empty one is listed', () => {
    const { row, shown } = reload(2);
    expect(row).toMatchObject({ why: null, action: { kind: 'reload', actor: 'c', weapon: 0 } });
    expect(brief(shown)).toEqual(['1 Shoot']);
    expect(brief(reload(0).shown)).toEqual(['r Reload']);
  });

  it('says why it can’t', () => {
    expect(reload(6).row?.why).toBe('nothing to reload');
    expect(reload(2, { spareRounds: 0 }).row?.why).toBe('no spare rounds');
    expect(reload(2, { mainUsed: true }).row?.why).toBe('the Main action is spent');
    expect(reload(0, { weapons: [knife()] }).row?.why).toBe('nothing to reload');
    expect(reload(0, { weapons: [] }).row).toBeUndefined();
  });

  it('needs no foe', () => {
    const { b, c } = setup({ weapons: [{ ...rifle, loaded: 2 }] });
    expect(rowForKey(b, c, SELF, undefined, 0, FOOT_KEYS.reload)?.why).toBeNull();
  });
});

describe('the weapon in hand', () => {
  it('is named with its ammunition and its mods, twins numbered', () => {
    const c = fighter('c', {
      weapons: [
        weapon({ loaded: 3 }),
        weapon(),
        knife({
          shockBurst: { damage: { count: 2, sides: 6, modifier: 0 }, shock: 2, state: 'armed' },
        }),
      ],
    });
    const hands = handsOf(c);
    expect(hands).toEqual([
      { key: 'heavy-pistol:1', name: 'Heavy Pistol 1', ammo: '3/8' },
      { key: 'heavy-pistol:2', name: 'Heavy Pistol 2', ammo: '8/8' },
      { key: 'knife:1', name: 'Armed: Knife', ammo: '' },
    ]);
    expect(handIndex(hands, 'knife:1')).toBe(2);
    expect(handIndex(hands, 'gone')).toBe(0);
    expect(handIndex(hands, undefined)).toBe(0);
  });
});
