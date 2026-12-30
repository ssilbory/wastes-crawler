import { describe, expect, it } from 'vitest';
import { autoTurn, finishTurn, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { plansNow, settlePlans } from '../../../../src/game/cwn/combat/foe-plans.ts';
import type { Spot } from '../../../../src/game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, weapon } from './helpers.ts';
import { kit, low } from './spell-helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Foe roles, Foe plans, and Foe magic.
const spot = (id: string, patch: Partial<Spot> = {}): Spot => ({
  ...{ id, side: 'enemy', band: 'close', cover: 'heavy', room: 1, art: 'wall', name: 'wall' },
  ...patch,
});
const on = (list: Combatant[], patch: Partial<Battle> = {}, spots: Spot[] = []) =>
  battle(list, { ground: { place: 'street', spots }, turn: 'enemy', first: 'party', ...patch });
const rusher = (id: string, patch: Partial<Combatant> = {}) =>
  foe(id, { weapons: [knife()], ...patch });
const mage = (spells: string[], patch: Partial<Combatant> = {}) =>
  foe('hex', { name: 'Hex', mage: kit(spells), ...patch });

describe('plans over a turn', () => {
  it('are settled as the crew’s turn begins, dropped as each foe acts, and settled again', () => {
    const b = on([fighter('a', { hp: 60 }), foe('g', { hp: 90 })], { turn: 'party' });
    settlePlans(b);
    expect(b.plans).toEqual({ g: { kind: 'shoot', target: 'a', weapon: 0 } });
    finishTurn(b, low);
    expect(b.turn).toBe('enemy');
    toPartyTurn(b, low);
    expect(b).toMatchObject({ round: 2, turn: 'party' });
    expect(b.plans).toEqual({ g: { kind: 'shoot', target: 'a', weapon: 0 } });
    expect(b.log.some((l) => l.includes('changes plans'))).toBe(false);
  });

  it('spoiled, show it, and the log says why the foe does something else', () => {
    const [a, c, g] = [fighter('a', { hp: 9 }), fighter('c', { hp: 60 }), foe('g')];
    const b = on([a, c, g], { turn: 'party' });
    settlePlans(b);
    const intent = { kind: 'shoot', target: 'a', weapon: 0 };
    expect(plansNow(b).get('g')).toEqual({ intent, spoiled: null });
    a.status = 'mortal';
    expect(plansNow(b).get('g')).toEqual({ intent, spoiled: 'a is out of the fight' });
    b.turn = 'enemy';
    autoTurn(b, low, g);
    expect(b.log[0]).toBe('g changes plans: a is out of the fight.');
    expect(b.log[1]).toMatch(/^g misses c/);
  });

  it('aren’t spoiled by the foes before them: two don’t rush two, nor share a spot or a spell', () => {
    const list = [fighter('a'), fighter('c', { hp: 5 }), rusher('r1'), rusher('r2')];
    const b = on(list, { turn: 'party' });
    settlePlans(b);
    expect(b.plans).toEqual({
      r1: { kind: 'rush', target: 'c' },
      r2: { kind: 'rush', target: 'c' },
    });
    const mages = ['m1', 'm2'].map((id) => ({ ...mage(['stun']), id }));
    const magic = on([fighter('a'), fighter('c'), ...mages], { turn: 'party' });
    settlePlans(magic);
    expect(Object.values(magic.plans ?? {}).map((i) => 'target' in i && i.target)).toEqual([
      'a',
      'c',
    ]);
    const blessed = fighter('a');
    blessed.spell.bless = 5;
    const dispels = ['m1', 'm2'].map((id) => ({ ...mage(['dispel', 'blast']), id }));
    const twice = on([blessed, ...dispels], { turn: 'party' });
    settlePlans(twice);
    expect(
      Object.values(twice.plans ?? {}).map(
        (i) => i.kind === 'magic' && i.does.kind === 'cast' && i.does.spell,
      ),
    ).toEqual(['dispel', 'blast']);
    expect(blessed.spell.bless).toBe(5);
  });

  it('leave the fight as it was', () => {
    const list = [
      ...[fighter('a'), foe('g', { weapons: [weapon({ loaded: 0, quickReload: true })] })],
      ...[rusher('r'), mage(['paralysis'])],
    ];
    const b = on(list, { turn: 'party' }, [spot('wall')]);
    const was = structuredClone({ list, log: b.log });
    settlePlans(b);
    expect({ list, log: b.log }).toEqual(was);
  });

  it('aren’t made by the down, the led astray, spirits, drones, or those with nothing to do', () => {
    const compelled = foe('compelled');
    compelled.spell.compelled = 'flee';
    const stunned = foe('stunned');
    stunned.spell.skipTurn = true;
    const list = [
      ...[foe('down', { status: 'dead' }), foe('mad', { deluded: true }), compelled, stunned],
      ...[foe('ghost', { kind: 'spirit' }), foe('stolen', { kind: 'drone' })],
    ];
    const b = on([fighter('a'), ...list], { turn: 'party' });
    settlePlans(b);
    expect(b.plans).toEqual({});
    expect(plansNow(on([fighter('a'), foe('g')])).size).toBe(0);
  });

  it('know the slow lose their action, or hurt too much to cast', () => {
    const slow = { until: 9, dice: 2 };
    const [weak, strong] = [foe('weak', { hp: 12 }), mage(['blast'], { hp: 40, maxHp: 40 })];
    weak.spell.slow = slow;
    strong.spell.slow = slow;
    const b = on([fighter('a'), weak, strong], { turn: 'party' }, [spot('wall')]);
    settlePlans(b);
    expect(b.plans).toEqual({
      weak: { kind: 'cover' },
      hex: { kind: 'shoot', target: 'a', weapon: 0 },
    });
  });

  it('aren’t made by those just arrived who have yet to act, nor by a runner about to go', () => {
    const list = [fighter('a'), foe('old'), foe('new')];
    const checks = { firstDeath: false, halfDown: false };
    const arrived = [{ ids: ['new'], round: 3, checks }];
    const now = (patch: Partial<Battle>) => {
      const b = on(structuredClone(list), { turn: 'party', round: 3, ...patch });
      settlePlans(b);
      return Object.keys(b.plans ?? {});
    };
    expect(now({ arrived })).toEqual(['old']);
    expect(now({ arrived, round: 4 })).toEqual(['old', 'new']);
    // The foes act first, so the new ones already have, and will again next round.
    expect(now({ arrived, first: 'enemy' })).toEqual(['old', 'new']);
    const runner = { id: 'old', round: 3, vehicle: 'buggy', away: false };
    expect(now({ runner, first: 'enemy' })).toEqual(['new']);
    expect(now({ runner })).toEqual(['old', 'new']);
  });

  it('kept from a free round are still held to when the crew acts again', () => {
    const [a, c] = [fighter('a'), fighter('c')];
    const surprise = { first: 'party' as const, log: 'Initiative.' };
    const b = on([a, c, foe('g')], { turn: 'party', surprise });
    settlePlans(b);
    expect(b.plans).toMatchObject({ g: { target: 'a' } });
    c.hp = 1;
    finishTurn(b, low);
    expect(b).toMatchObject({ turn: 'party', round: 2 });
    expect(b.plans).toMatchObject({ g: { target: 'a' } });
  });
});
