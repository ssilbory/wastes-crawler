import { describe, expect, it } from 'vitest';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { problem, type Intent } from '../../../../src/game/cwn/combat/foe-intents.ts';
import { plansNow } from '../../../../src/game/cwn/combat/foe-plans.ts';
import type { Spot } from '../../../../src/game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, weapon } from './helpers.ts';
import { kit, low } from './spell-helpers.ts';

// Plans made with no one to fight, once there is someone (Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Foe plans, Range bands, and Melee engage).
const wall: Spot = {
  ...{ id: 'wall', side: 'enemy', band: 'close', cover: 'heavy', room: 1, art: 'wall' },
  name: 'wall',
};
const on = (list: Combatant[], spots: Spot[] = []): Battle =>
  battle(list, { ground: { place: 'street', spots }, turn: 'enemy', first: 'party' });
const rusher = (patch: Partial<Combatant> = {}) => foe('g', { weapons: [knife()], ...patch });
const melee = { band: 'melee' } as const;
const REACH = 'a has come within reach';
const move: Intent = { kind: 'move' };
const cover: Intent = { kind: 'cover' };
const reload: Intent = { kind: 'reload', weapon: 0 };

/** A foe's turn with a plan it made earlier: what spoils it, and what then comes of it. */
function play(plan: Intent, g: Combatant, crew: Combatant[], spots: Spot[] = []) {
  const b = on([...crew, g], spots);
  b.plans = { g: plan };
  const why = problem(b, g, plan);
  autoTurn(b, low, g);
  return { b, why, struck: (b.events ?? []).map((e) => e.target) };
}

describe('a foe that meant to move in', () => {
  it('fights whoever has met it in melee', () => {
    const { b, why, struck } = play(move, rusher(melee), [fighter('a', melee)]);
    expect(why).toBe(REACH);
    expect(struck).toEqual(['a']);
    expect(b.log[0]).toBe(`g changes plans: ${REACH}.`);
  });

  it('engages whoever has stepped into reach', () => {
    const a = fighter('a');
    const { why, struck } = play(move, rusher(), [a]);
    expect([why, a.band, struck]).toEqual([REACH, 'melee', ['a']]);
  });

  it('fires on whoever has charged it, if it can’t fight there', () => {
    const rifle = weapon({ twoHanded: true, name: 'Rifle', range: { normal: 10, max: 30 } });
    const g = foe('g', { ...melee, weapons: [rifle] });
    const { why, struck } = play(move, g, [fighter('a', melee)]);
    expect([why, g.band, struck]).toEqual([REACH, 'close', ['a']]);
  });

  it('uses magic on whoever it can now reach', () => {
    const mage = foe('g', { mage: kit(['blast']), weapons: [] });
    const { b, why } = play(move, mage, [fighter('a')]);
    expect(why).toBe(REACH);
    expect(b.log.join()).toMatch(/g casts/);
  });

  it('still moves in while no one is near enough', () => {
    const far = play(move, rusher(), [fighter('a', { band: 'far' })]);
    expect([far.why, far.struck]).toEqual([null, []]);
  });

  it('shows the crew that it will do something else', () => {
    const b = on([fighter('a'), rusher()]);
    Object.assign(b, { turn: 'party', plans: { g: move } });
    expect(plansNow(b).get('g')).toEqual({ intent: move, spoiled: REACH });
  });
});

describe('a foe that meant to take cover or reload', () => {
  it('doesn’t sit behind cover with someone to shoot', () => {
    const { why, struck } = play(cover, foe('g'), [fighter('a')], [wall]);
    expect([why, struck]).toEqual([REACH, ['a']]);
  });

  it('says what keeps it from cover', () => {
    const why = (patch: Partial<Combatant>, spots = [wall]) => {
      const g = foe('g', { mainUsed: true, ...patch });
      return problem(on([fighter('a', melee), g], spots), g, cover);
    };
    expect(why({})).toBeNull();
    expect(why(melee)).toBe('it’s in melee');
    expect(why({ fixed: true })).toBe('it can’t move');
    expect(why({ moveUsed: true })).toBe('it has no move left');
    expect(why({}, [])).toBe('there’s no cover left');
  });

  it('reloads whoever is about, but not in melee with a way to fight there', () => {
    const armed = (patch: Partial<Combatant>, ...more: Combatant['weapons']) =>
      foe('g', { weapons: [weapon({ loaded: 0 }), ...more], ...patch });
    expect(play(reload, armed({}, weapon()), [fighter('a')])).toMatchObject({ why: null });
    const met = play(reload, armed(melee, knife()), [fighter('a', melee)]);
    expect([met.why, met.struck]).toEqual([REACH, ['a']]);
    const bare = play(reload, armed(melee), [fighter('a', melee)]);
    expect([bare.why, bare.b.log[0]]).toEqual([null, 'g reloads Heavy Pistol.']);
    const mage = armed({ ...melee, mage: kit(['blast']) });
    expect(play(reload, mage, [fighter('a', melee)]).why).toBe(REACH);
  });
});

describe('a foe that loses its turn', () => {
  const shoot: Intent = { kind: 'shoot', target: 'a', weapon: 0 };
  const lose = (patch: Partial<Combatant>) => {
    const [g, other, last] = [foe('g', patch), foe('other'), foe('last')];
    const b = on([fighter('a', { hp: 90 }), other, g, last]);
    b.plans = { other: shoot, g: shoot, last: shoot };
    for (const c of [other, g, last]) autoTurn(b, low, c);
    return (b.events ?? []).map((e) => [e.actor, e.target, Object.keys(e.plans ?? {}).sort()]);
  };

  it('has no plan in the blow it strikes at its own side, nor after it', () => {
    const spell = { ...foe('x').spell, compelled: 'attack-ally' as const };
    expect(lose({ spell })).toEqual([
      ['other', 'a', ['g', 'last', 'other']],
      ['g', 'other', ['last']],
      ['last', 'a', ['last']],
    ]);
  });

  it('has none once it has fired at nothing, or run', () => {
    const after = [
      ['other', 'a', ['g', 'last', 'other']],
      ['last', 'a', ['last']],
    ];
    expect(lose({ deluded: true })).toEqual(after);
    expect(lose({ spell: { ...foe('x').spell, compelled: 'flee' } })).toEqual(after);
  });
});
