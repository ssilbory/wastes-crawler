import { describe, expect, it } from 'vitest';
import { loadChromeFigures } from '../../../src/data/cwn.ts';
import type { Plan } from '../../../src/game/cwn/combat/foe-plans.ts';
import { snapshot } from '../../../src/render/foot/beats.ts';
import { footFighters, shortName, type FootCast } from '../../../src/render/foot/foot-view.ts';
import { operatorLook } from '../../../src/render/pixel/operator.ts';
import { cwn } from '../../game/cwn/fixture.ts';
import { battle, fighter, foe, nth } from '../../game/cwn/combat/helpers.ts';
import { ground } from './setup.ts';

const look = operatorLook(cwn, {
  ...{ id: 'mara', cyber: [], worn: null, deck: null, hp: 4, maxHp: 4 },
});
const cast: FootCast = {
  figures: loadChromeFigures(),
  npcs: cwn.npcs,
  looks: new Map([['mara', look]]),
};
const focus = {
  ...{ actor: 'mara', target: 'f', hands: { mara: 0 } },
  recent: new Map([['d', []]]),
};

describe('everyone in a fight on foot', () => {
  const b = battle([
    foe('f', { name: 'Gang Member 2', look: { from: 'npc', id: 'gang-member' }, band: 'extreme' }),
    fighter('mara', { name: 'Mara Vale', cover: true, totalDefense: true, hp: 5 }),
    fighter('stranger', { name: 'Ives Calder', status: 'mortal', cover: true, hp: -2 }),
    fighter('d', { kind: 'drone', name: "Mara Vale's Roach", status: 'destroyed' }),
  ]);
  const all = footFighters(b, cast, focus);

  it('lists the crew first, by the names they go by', () => {
    expect(all.map((f) => f.short)).toEqual(['Mara', 'Ives', 'Roach', 'Gang Member 2']);
    b.combatants.push(fighter('m2', { name: 'Mara Quill' }));
    expect(shortName(b, nth(b.combatants, 1))).toBe('Mara Vale');
    b.combatants.pop();
  });

  it('shows who is hurt, out, in cover, and braced', () => {
    const half = { heavy: false, takes: '−2', words: 'In cover' };
    expect(nth(all, 0)).toMatchObject({ health: 0.5, fate: '', cover: half, defending: true });
    expect(nth(all, 0).detail).toBe(
      'Mara Vale · close · HP 5/10 · in cover · Heavy Pistol 8/8 · 16 spare rounds · total defense',
    );
    expect(nth(all, 1)).toMatchObject({ hp: 0, fate: 'dying', cover: null, defending: false });
    expect(nth(all, 2)).toMatchObject({ fate: 'wrecked' });
  });

  it('tells the layout who is out, who is picked, and how tall they are', () => {
    expect(all.map((f) => f.stander.out)).toEqual([false, true, true, false]);
    expect(all.map((f) => f.stander.pinned)).toEqual([true, false, false, true]);
    expect(all.map((f) => f.stander.recent)).toEqual([false, false, true, false]);
    expect(nth(all, 3).stander.band).toBe('far');
    expect(nth(all, 1).stander).toMatchObject({ size: 1, top: 24 });
    expect(nth(all, 2).stander.top).toBe(nth(all, 2).figure.top);
  });

  it('shows what a foe means to do and its role, and keeps its target in sight', () => {
    const on = { ...b, ground: ground() };
    const plan = { intent: { kind: 'shoot', target: 'stranger', weapon: 0 }, spoiled: null };
    const ives = nth(b.combatants, 2);
    Object.assign(ives, { status: 'up', hp: 4 });
    const seen = footFighters(on, cast, focus, undefined, new Map([['f', plan as Plan]]));
    const f = nth(seen, 3);
    expect(f).toMatchObject({ role: 'Shooter', leads: false, plan: { tag: 'Shooting Ives' } });
    expect(f.detail).toMatch(/ · shooter · Shooting Ives Calder with Heavy Pistol$/);
    expect(seen.map((x) => x.stander.pinned)).toEqual([true, true, false, true]);
    expect(nth(seen, 0)).toMatchObject({ role: '', leads: false, plan: null });
    Object.assign(ives, { status: 'mortal', hp: -2 });
    const idle = footFighters(on, cast, { ...focus, actor: null, target: null });
    expect(idle.some((x) => x.stander.pinned)).toBe(false);
    const chief = foe('f', { role: { fights: 'rusher', leads: true } });
    const led = footFighters({ ...on, combatants: [chief] }, cast, focus);
    expect(nth(led, 0)).toMatchObject({ role: 'Leader, fights as a rusher', leads: true });
  });

  it('shows a moment of a replay in place of now, without whoever came later', () => {
    const before = snapshot(b);
    nth(b.combatants, 0).hp = 0;
    b.combatants.push(foe('late'));
    const then = footFighters(b, cast, { ...focus, hands: {} }, before);
    expect(then.map((f) => f.id)).not.toContain('late');
    expect(then.find((f) => f.id === 'f')?.hp).toBe(10);
  });
});

describe('team moves on the plates', () => {
  it('are told in full, and are as they were at a moment of a replay', () => {
    const b = battle([
      fighter('mara', { name: 'Mara Vale', team: { hold: { weapon: 0, until: null } } }),
      foe('f', { name: 'Gang Member', markedBy: 'mara' }),
      fighter('jin', { name: 'Jin Park', team: { gang: { on: 'f', weapon: 0 } } }),
    ]);
    const before = snapshot(b);
    const [mara, jin, f] = footFighters(b, cast, focus);
    expect(jin?.team[0]).toMatchObject({ tag: 'Gang on Gang Member', brief: 'Gang Member' });
    expect(mara?.detail).toMatch(/ · Holding Heavy Pistol for any foe who comes closer$/);
    expect([mara?.team.length, mara?.stander.tagged]).toEqual([1, true]);
    expect(f?.detail).toMatch(/ · marked by Mara Vale$/);
    expect(f?.stander.tagged).toBe(false);
    delete nth(b.combatants, 0).team;
    delete nth(b.combatants, 1).markedBy;
    delete nth(b.combatants, 2).team;
    expect(footFighters(b, cast, focus).map((x) => x.team.length + x.chips.length)).toEqual([
      0, 0, 0,
    ]);
    const then = footFighters(b, cast, focus, before);
    expect(then.map((x) => x.team.length + x.chips.length)).toEqual([1, 1, 2]);
    const now = snapshot(b);
    nth(b.combatants, 0).team = { hold: { weapon: 0, until: null } };
    nth(b.combatants, 1).markedBy = 'mara';
    expect(footFighters(b, cast, focus, now).map((x) => x.team.length + x.chips.length)).toEqual([
      0, 0, 0,
    ]);
  });
});
