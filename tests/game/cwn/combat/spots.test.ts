import { describe, expect, it } from 'vitest';
import { act, whyNot, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn, playSide } from '../../../../src/game/cwn/combat/ai.ts';
import { aim } from '../../../../src/game/cwn/combat/attack.ts';
import { engage } from '../../../../src/game/cwn/combat/engage.ts';
import { flee } from '../../../../src/game/cwn/combat/harm.ts';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import {
  betterSpot,
  coverOf,
  holdersOf,
  spotProblem,
  spotsInReach,
  type Spot,
} from '../../../../src/game/cwn/combat/spots.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { caster, high, low, s } from './spell-helpers.ts';

const spot = (id: string, patch: Partial<Spot> = {}): Spot => ({
  ...{ id, side: 'party', band: 'close', cover: 'light', room: 1, art: 'crates', name: 'crates' },
  ...patch,
});
const SPOTS: Spot[] = [
  spot('crates'),
  spot('wall', { cover: 'heavy', room: 2, art: 'wall', name: 'concrete wall' }),
  spot('car', { band: 'far', cover: 'heavy', art: 'car', name: 'wrecked car' }),
  spot('theirs', { side: 'enemy', cover: 'heavy', art: 'wall', name: 'concrete wall' }),
];
const ground = () => ({ place: 'street' as const, spots: structuredClone(SPOTS) });
const on = (list: Combatant[], patch = {}) => battle(list, { ground: ground(), ...patch });
const take = (actor: string, id: string): Action => ({ kind: 'take-spot', actor, spot: id });

describe('taking a spot (Sam’s calls: Cover spots; CWN 2.4.3)', () => {
  it('costs the Move, then the Main as a second move', () => {
    const a = fighter('a');
    const b = on([a, foe('g')]);
    expect(act(b, low, take('a', 'crates'))).toBeNull();
    expect(a).toMatchObject({ spot: 'crates', band: 'close', moveUsed: true, mainUsed: false });
    expect(b.log).toEqual(['a takes cover behind the crates.']);
    expect(act(b, low, take('a', 'car'))).toBeNull();
    expect(a).toMatchObject({ spot: 'car', band: 'far', mainUsed: true });
    expect(b.log.at(-1)).toBe('a takes cover behind the wrecked car at far range.');
    expect(whyNot(b, take('a', 'crates'))).toBe('no action left to move with');
  });

  it('reaches only a free spot of their own, a band away at most', () => {
    const [a, c, d] = [fighter('a'), fighter('c', { spot: 'wall' }), fighter('d')];
    const b = on([a, c, d, foe('g')]);
    expect(whyNot(b, take('a', 'nowhere'))).toBe('no such cover');
    expect(whyNot(b, take('a', 'theirs'))).toBe('no such cover');
    expect(whyNot(b, take('c', 'wall'))).toBe('already behind it');
    a.band = 'melee';
    expect(whyNot(b, take('a', 'car'))).toBe('out of reach');
    expect(whyNot(b, take('a', 'crates'))).toBeNull();
    a.band = 'far';
    expect(whyNot(b, take('a', 'crates'))).toBeNull();
    // The wall has room for two.
    expect(act(b, low, take('a', 'wall'))).toBeNull();
    expect(holdersOf(b, nth(SPOTS, 1)).map((x) => x.id)).toEqual(['a', 'c']);
    expect(whyNot(b, take('d', 'wall'))).toBe('no room behind it');
    expect(whyNot(battle([d, foe('g')]), take('d', 'wall'))).toBe('no such cover');
  });

  it('is never for drones or spirits', () => {
    for (const kind of ['drone', 'spirit'] as const) {
      const a = fighter('a', { kind });
      const b = on([a, fighter('c'), foe('g')]);
      expect(whyNot(b, take('a', 'crates'))).not.toBeNull();
      expect(spotProblem(b, a, 'crates')).toBe('drones and spirits don’t use cover');
      expect(spotsInReach(b, a)).toEqual([]);
    }
  });

  it('is refused as a move is: bolted down, or snared', () => {
    const a = fighter('a', { fixed: true });
    const b = on([a, foe('g')]);
    expect(whyNot(b, take('a', 'crates'))).toBe('it’s bolted in place');
    a.fixed = false;
    a.spell.snared = true;
    expect(whyNot(b, take('a', 'crates'))).toBe('held fast by a snare');
  });

  it('takes the place of the old cover, which is only for fights with no ground', () => {
    const a = fighter('a');
    expect(whyNot(on([a, foe('g')]), { kind: 'cover', actor: 'a' })).toBe(
      'pick a spot to take cover in',
    );
    expect(whyNot(battle([a, foe('g')]), { kind: 'cover', actor: 'a' })).toBeNull();
  });

  it('draws the free attacks of leaving melee, and is lost to one that drops them', () => {
    const inMelee = (hp: number, patch: Partial<Combatant> = {}) => {
      const a = fighter('a', { band: 'melee', hp, ...patch });
      const g = foe('g', { band: 'melee', weapons: [knife()] });
      const b = on([a, g]);
      expect(act(b, high, take('a', 'wall'))).toBeNull();
      return { a, b };
    };
    const lived = inMelee(20);
    expect(lived.b.log[0]).toBe('g strikes at a as they pull back.');
    expect(lived.a).toMatchObject({ band: 'close', spot: 'wall' });
    expect(lived.a.hp).toBeLessThan(20);
    const fell = inMelee(1);
    expect(fell.a).toMatchObject({ band: 'melee', status: 'mortal', moveUsed: true });
    expect(fell.a.spot).toBeUndefined();
    const withdrawn = inMelee(20, { withdrawn: true });
    expect(withdrawn.a).toMatchObject({ hp: 20, spot: 'wall' });
  });

  it('nearer the foe, can be turned back by a spirit’s Mislead', () => {
    const imp = foe('imp', { kind: 'spirit' });
    imp.spirit = {
      ...{ summoner: 'x', ritual: true, hitDice: 1, form: 'spirit', powers: ['mislead'] },
      ...{ level: 1, readyRound: 1, uses: {}, misleadRound: null, aura: null },
    };
    const a = fighter('a', { band: 'far', spot: 'car' });
    const b = on([a, imp, foe('g')]);
    act(b, low, take('a', 'crates'));
    expect(a.band).toBe('far');
    expect(a.spot).toBeUndefined();
    expect(b.log).toEqual(['imp leads a astray.', 'a moves back to far range.']);
    // Going back for it isn't an advance.
    const c = fighter('c');
    act(on([c, structuredClone({ ...imp }), foe('g')]), low, take('c', 'car'));
    expect(c.spot).toBe('car');
  });
});

describe('what a spot is worth (CWN 2.4.5.2)', () => {
  const held = (id?: string, band: Combatant['band'] = 'close') => {
    const g = foe('g', { band, ...(id && { spot: id }) });
    const b = on([fighter('a'), g]);
    nth(b.ground?.spots ?? [], 0).side = 'enemy';
    return { b, g };
  };

  it('is -2 in light cover, -4 in heavy, and nothing in the open or in melee', () => {
    const worth = (id?: string, band?: Combatant['band']) => {
      const { b, g } = held(id, band);
      return coverOf(b, weapon(), g);
    };
    expect([worth('crates'), worth('theirs'), worth(), worth('theirs', 'melee')]).toEqual([
      -2, -4, 0, 0,
    ]);
    const { b, g } = held();
    // The old flag means nothing on ground with cover.
    g.cover = true;
    expect(coverOf(b, weapon(), g)).toBe(0);
    delete b.ground;
    expect(coverOf(b, weapon({ gunlink: true }), g)).toBe(-2);
  });

  it('is 2 less to a firearm on a working Gunlink, and never a bonus', () => {
    const gun = weapon({ gunlink: true });
    const worth = (id?: string) => {
      const { b, g } = held(id);
      return coverOf(b, gun, g);
    };
    expect([worth('crates'), worth('theirs'), worth()]).toEqual([0, -2, 0]);
  });

  it('goes into the roll, and the odds the screen shows', () => {
    const { b, g } = held('theirs');
    const a = nth(b.combatants, 0);
    expect(aim(b, a, weapon(), g)).toEqual({ ok: true, modifier: -4 });
    const chance = (id?: string) => {
      const h = held(id);
      const shooter = nth(h.b.combatants, 0);
      return attackOdds(h.b, shooter, nth(shooter.weapons, 0), h.g)?.hit ?? 0;
    };
    expect(chance() - chance('crates')).toBeCloseTo(0.1);
    expect(chance() - chance('theirs')).toBeCloseTo(0.2);
  });

  it('hides them from Arson’s flames, which no Gunlink aims', () => {
    // Shoot 2, Cast 1, and a 9 make 12: enough for AC 10 in light cover, not in heavy.
    const burnt = (id: string) => {
      const { b, g } = held(id);
      b.combatants[0] = caster(['arson']);
      act(b, s([9]), { kind: 'cast', actor: 'm', spell: 'arson', target: 'g' });
      return g.hp < g.maxHp || g.status !== 'up';
    };
    expect([burnt('crates'), burnt('theirs')]).toEqual([true, false]);
  });
});

describe('leaving a spot', () => {
  it('happens on a move, a charge, a pull into melee, a fall, and running', () => {
    const a = fighter('a', { spot: 'crates', weapons: [knife()] });
    const g = foe('g', { spot: 'theirs', weapons: [knife()] });
    const b = on([a, g]);
    act(b, low, { kind: 'charge', actor: 'a', weapon: 0, target: 'g' });
    expect([a.spot, g.spot]).toEqual([undefined, undefined]);
    const c = fighter('c', { spot: 'crates' });
    act(on([c, g]), low, { kind: 'move', actor: 'c', toward: false });
    expect(c.spot).toBeUndefined();
    const prey = fighter('p', { spot: 'crates' });
    expect(engage(on([prey, { ...g, band: 'melee' }]), { ...g, band: 'melee' })).toBe(true);
    expect(prey.spot).toBeUndefined();
    const shot = foe('s', { hp: 1, spot: 'theirs' });
    act(on([fighter('x'), shot]), high, { kind: 'attack', actor: 'x', weapon: 0, target: 's' });
    expect(shot.status).toBe('dead');
    expect(shot.spot).toBeUndefined();
    const runner = foe('r', { spot: 'theirs' });
    flee(runner);
    expect(runner.spot).toBeUndefined();
  });

  it('happens to a mage out from overcasting, and to one held by Paralysis', () => {
    // The hit's three d6 and the save, then the d20 on the overcasting table.
    for (const d20 of [2, 4, 8]) {
      const m = caster(['blast'], { spot: 'crates' });
      const b = on([m, foe('g', { hp: 90, maxHp: 90 })]);
      act(b, s([1, 1, 1, 1, d20]), {
        ...{ kind: 'cast', actor: 'm', spell: 'blast', target: 'g', overcast: true },
      });
      expect(m.status).not.toBe('up');
      expect(m.spot).toBeUndefined();
    }
    const strained = caster(['blast'], { spot: 'crates', strain: { taken: 9, room: 1 } });
    const b = on([strained, foe('g', { hp: 90, maxHp: 90 })]);
    act(b, s([1, 1, 1, 1, 8]), {
      ...{ kind: 'cast', actor: 'm', spell: 'blast', target: 'g', overcast: true },
    });
    expect([strained.status, strained.spot]).toEqual(['down', undefined]);
    const g = foe('g', { spot: 'theirs' });
    act(on([caster(['paralysis']), g]), s([8, 8, 8, 1]), {
      ...{ kind: 'cast', actor: 'm', spell: 'paralysis', target: 'g' },
    });
    expect([g.status, g.spot]).toEqual(['disabled', undefined]);
  });

  it('frees it for the next one', () => {
    const [a, c] = [fighter('a', { spot: 'crates' }), fighter('c')];
    const b = on([a, c, foe('g')]);
    expect(whyNot(b, take('c', 'crates'))).toBe('no room behind it');
    act(b, low, { kind: 'move', actor: 'a', toward: false });
    expect(whyNot(b, take('c', 'crates'))).toBeNull();
  });
});

describe('the spots in reach', () => {
  it('go heavy first, then those that need no change of band', () => {
    const a = fighter('a');
    const b = on([a, foe('g')]);
    expect(spotsInReach(b, a).map((x) => x.id)).toEqual(['wall', 'car', 'crates']);
    a.band = 'far';
    expect(spotsInReach(b, a).map((x) => x.id)).toEqual(['car', 'wall', 'crates']);
    expect(spotsInReach(battle([a]), a)).toEqual([]);
  });

  it('are worth moving to only for better cover in the same band', () => {
    const a = fighter('a');
    const b = on([a, fighter('c', { spot: 'wall' }), fighter('d', { spot: 'wall' })]);
    expect(betterSpot(b, a, true)?.id).toBe('crates');
    a.spot = 'crates';
    expect(betterSpot(b, a, true)).toBeUndefined();
    b.combatants.pop();
    expect(betterSpot(b, a, true)?.id).toBe('wall');
    a.band = 'melee';
    expect(betterSpot(b, a, true)).toBeUndefined();
  });
});

describe('fighters the game plays', () => {
  it('shoot, then take the best cover in their band', () => {
    const g = foe('g', { weapons: [weapon(), knife()] });
    const b = on([fighter('a', { hp: 50 }), g], { turn: 'enemy' });
    autoTurn(b, low, g);
    expect(g).toMatchObject({ mainUsed: true, spot: 'theirs' });
    // Settled there, they stay.
    Object.assign(g, { mainUsed: false, moveUsed: false });
    autoTurn(b, low, g);
    expect(g).toMatchObject({ mainUsed: true, moveUsed: false });
    const hired = fighter('h', { kind: 'npc', morale: 8 });
    autoTurn(on([hired, foe('x', { hp: 50 })]), low, hired);
    expect(hired.spot).toBe('wall');
  });

  it('close instead with nothing to shoot', () => {
    const g = foe('g', { weapons: [knife()], band: 'far' });
    const b = on([fighter('a', { band: 'far' }), g], { turn: 'enemy' });
    autoTurn(b, low, g);
    expect(g).toMatchObject({ band: 'melee', moveUsed: true, mainUsed: true });
    expect(g.spot).toBeUndefined();
  });

  it('take cover while they wait for the next wave', () => {
    const a = fighter('a', { weapons: [knife()] });
    const b = on([a], { waves: [{ round: 3, combatants: [foe('late')] }] });
    playSide(b, low);
    expect(a).toMatchObject({ spot: 'wall', band: 'close' });
  });
});
