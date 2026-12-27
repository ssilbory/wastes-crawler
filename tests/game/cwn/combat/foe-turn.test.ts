import { describe, expect, it } from 'vitest';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { intentOf, problem, type Intent } from '../../../../src/game/cwn/combat/foe-intents.ts';
import type { Spot } from '../../../../src/game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, weapon } from './helpers.ts';
import { high, kit, low } from './spell-helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Foe roles, Foe plans, and Foe magic.
const spot = (id: string, patch: Partial<Spot> = {}): Spot => ({
  ...{ id, side: 'enemy', band: 'close', cover: 'heavy', room: 1, art: 'wall', name: 'wall' },
  ...patch,
});
const on = (list: Combatant[], patch: Partial<Battle> = {}, spots: Spot[] = []) =>
  battle(list, { ground: { place: 'street', spots }, turn: 'enemy', first: 'party', ...patch });
const rusher = (id: string, patch: Partial<Combatant> = {}) =>
  foe(id, { weapons: [knife()], ...patch });
const shotgun = (patch = {}) =>
  weapon({ id: 'shotgun', name: 'Shotgun', range: { normal: 10, max: 30 }, ...patch });
const mage = (spells: string[], patch: Partial<Combatant> = {}) =>
  foe('hex', { name: 'Hex', mage: kit(spells), ...patch });

/** What a foe would do, what it then does, and where it ends up. */
function turn(c: Combatant, crew: Combatant[], spots: Spot[] = [], patch: Partial<Battle> = {}) {
  const b = on([...crew, c], patch, spots);
  const intent = intentOf(b, c);
  autoTurn(b, low, c);
  return { b, intent };
}

describe('a rusher', () => {
  it('closes in and strikes, passing cover by', () => {
    const [a, r] = [fighter('a', { hp: 30 }), rusher('r')];
    const { b, intent } = turn(r, [a], [spot('wall')]);
    expect(intent).toEqual({ kind: 'rush', target: 'a' });
    expect(b.log.slice(0, 3)).toEqual([
      'r moves in to melee range.',
      'r closes with a.',
      expect.stringMatching(/^r (misses|deals)/),
    ]);
    expect([r.band, a.band, r.spot]).toEqual(['melee', 'melee', undefined]);
    expect(b.plans).toEqual({});
  });

  it('spends both actions getting there from far off, or comes as far as it can', () => {
    const [a, r] = [fighter('a'), rusher('r', { band: 'far' })];
    const { b } = turn(r, [a]);
    expect([r.band, a.band, r.mainUsed]).toEqual(['melee', 'melee', true]);
    expect(b.events).toBeUndefined();
    const [far, slow] = [fighter('a', { band: 'far' }), rusher('r')];
    expect(turn(slow, [far]).intent).toEqual({ kind: 'move' });
    expect([slow.band, far.band]).toEqual(['melee', 'far']);
  });

  it('strikes one already in melee, and steps up to one near it when alone there', () => {
    const [a, c, r] = [fighter('a'), fighter('c', { band: 'melee' }), rusher('r')];
    expect(turn(r, [a, c]).intent).toEqual({ kind: 'rush', target: 'c' });
    const [near, alone] = [fighter('a'), rusher('r', { band: 'melee' })];
    const { b } = turn(alone, [near]);
    expect(b.log[0]).toBe('r closes with a.');
    expect(alone.moveUsed).toBe(true);
  });

  it('shoots when it can’t get to anyone', () => {
    const r = rusher('r', {
      weapons: [knife(), weapon()],
      role: { fights: 'rusher', leads: false },
    });
    expect(turn(r, [fighter('a', { band: 'far' })]).intent).toMatchObject({ kind: 'shoot' });
    r.fixed = true;
    r.mainUsed = false;
    expect(intentOf(on([fighter('a'), r]), r)).toMatchObject({ kind: 'shoot' });
  });
});

describe('a shooter', () => {
  it('fires from where it is, then takes the best cover in its band', () => {
    const g = foe('g');
    const { b, intent } = turn(g, [fighter('a')], [spot('wall'), spot('car', { band: 'far' })]);
    expect(intent).toEqual({ kind: 'shoot', target: 'a', weapon: 0 });
    expect(b.log[0]).toMatch(/^g misses a/);
    expect(g.spot).toBe('wall');
  });

  it('steps in for a shot, behind cover if there is any', () => {
    const far = () => foe('g', { band: 'far', weapons: [shotgun()] });
    const covered = far();
    const { b, intent } = turn(covered, [fighter('a')], [spot('wall')]);
    expect(intent).toEqual({ kind: 'shoot', target: 'a', weapon: 0 });
    expect(covered).toMatchObject({ band: 'close', spot: 'wall', mainUsed: true });
    expect(b.events?.length).toBe(1);
    const open = far();
    turn(open, [fighter('a')]);
    expect(open).toMatchObject({ band: 'close', mainUsed: true });
  });

  it('reloads: a bow and shoots, a gun and waits', () => {
    const bow = foe('g', { weapons: [weapon({ magazine: 1, loaded: 0, quickReload: true })] });
    const quick = turn(bow, [fighter('a')]);
    expect(quick.intent).toMatchObject({ kind: 'shoot' });
    expect(quick.b.log[0]).toBe('g reloads Heavy Pistol.');
    expect(quick.b.events?.length).toBe(1);
    const gun = foe('g', { weapons: [weapon({ loaded: 0 })] });
    const slow = turn(gun, [fighter('a')], [spot('wall')]);
    expect(slow.intent).toEqual({ kind: 'reload', weapon: 0 });
    expect(gun).toMatchObject({ spot: 'wall', mainUsed: true });
    expect(gun.weapons[0]?.loaded).toBe(8);
  });

  it('comes no nearer than close when no one is in range', () => {
    const g = foe('g', { band: 'far', weapons: [shotgun()] });
    const { intent } = turn(g, [fighter('a', { band: 'far' })], [spot('wall')]);
    expect(intent).toEqual({ kind: 'move' });
    expect(g.spot).toBe('wall');
    g.mainUsed = false;
    g.moveUsed = false;
    expect(intentOf(on([fighter('a', { band: 'far' }), g]), g)).toBeNull();
  });

  it('caught in melee, fights with what works there, and else breaks away to shoot', () => {
    const caught = (weapons: Combatant['weapons']) => {
      const g = foe('g', { band: 'melee', weapons });
      const a = fighter('a', { band: 'melee', weapons: [knife()], hp: 30 });
      return { g, ...turn(g, [a], [spot('wall')]) };
    };
    const blade = caught([weapon({ twoHanded: true }), knife()]);
    expect(blade.intent).toEqual({ kind: 'rush', target: 'a' });
    expect(blade.g.band).toBe('melee');
    const gun = caught([shotgun({ twoHanded: true })]);
    expect(gun.intent).toEqual({ kind: 'shoot', target: 'a', weapon: 0 });
    expect(gun.b.log[0]).toBe('a strikes at g as they pull back.');
    expect(gun.g.spot).toBe('wall');
    expect(gun.b.log.at(-1)).toMatch(/^g misses a/);
    // The free blow of leaving can drop it.
    const weak = foe('g', { band: 'melee', hp: 1, weapons: [shotgun({ twoHanded: true })] });
    const b = on([fighter('a', { band: 'melee', weapons: [knife()] }), weak]);
    autoTurn(b, high, weak);
    expect([weak.status, b.events?.length, b.winner]).toEqual(['dead', 1, 'party']);
  });

  it('left alone in the melee band, falls back once it has shot', () => {
    const g = foe('g', { band: 'melee' });
    turn(g, [fighter('a')]);
    expect(g).toMatchObject({ band: 'close', mainUsed: true });
  });

  it('with no action to shoot with, takes cover', () => {
    const g = foe('g', { mainUsed: true });
    expect(turn(g, [fighter('a')], [spot('wall')]).intent).toEqual({ kind: 'cover' });
    expect(g.spot).toBe('wall');
    const out = foe('g', { mainUsed: true, moveUsed: true });
    expect(turn(out, [fighter('a')], [spot('wall')]).intent).toBeNull();
    expect(out.spot).toBeUndefined();
  });

  it('bolted down or snared, stays put', () => {
    const g = foe('g', { fixed: true, band: 'far', weapons: [shotgun()] });
    expect(turn(g, [fighter('a')], [spot('car', { band: 'far' })]).intent).toBeNull();
    expect([g.band, g.spot]).toEqual(['far', undefined]);
  });
});

describe('what spoils a plan', () => {
  const shootA: Intent = { kind: 'shoot', target: 'a', weapon: 0 };
  const rushA: Intent = { kind: 'rush', target: 'a' };
  const why = (i: Intent, c: Combatant, crew: Combatant[], spots: Spot[] = []) =>
    problem(on([...crew, c], {}, spots), c, i);

  it('is a target down or gone over, out of reach, or behind someone else', () => {
    const g = foe('g');
    expect(why(shootA, g, [fighter('a')])).toBeNull();
    expect(why(shootA, g, [fighter('a', { status: 'mortal' })])).toBe('a is out of the fight');
    expect(why(shootA, g, [fighter('a', { side: 'enemy' })])).toBe('a is on its side now');
    const r = rusher('r');
    expect(why(rushA, r, [fighter('a')])).toBeNull();
    expect(why(rushA, r, [fighter('a', { band: 'far' })])).toBe('a is out of reach');
    expect(why(rushA, r, [fighter('a'), fighter('c', { band: 'melee' })])).toBe(
      'the way to a is barred',
    );
  });

  it('is a lost action, an empty gun, or no way to move', () => {
    const a = fighter('a');
    expect(why(shootA, foe('g', { mainUsed: true }), [a])).toBe('it has no action left');
    expect(why(shootA, foe('g', { weapons: [weapon({ loaded: 0 })] }), [a])).toBe(
      'no shot at a, empty',
    );
    expect(why(shootA, foe('g', { band: 'far', moveUsed: true, weapons: [shotgun()] }), [a])).toBe(
      'no shot at a, out of range',
    );
    const melee = { band: 'melee' as const };
    const armed = foe('g', { ...melee, weapons: [shotgun({ twoHanded: true }), knife()] });
    expect(why(shootA, armed, [fighter('a', melee)])).toBe(
      'no shot at a, two-handed guns can’t fire in melee',
    );
    expect(why(rushA, rusher('r', { ...melee, mainUsed: true }), [fighter('a', melee)])).toBe(
      'it has no action left',
    );
    const snared = rusher('r');
    snared.spell.snared = true;
    expect(why(rushA, snared, [a])).toBe('it can’t get to a');
    expect(why({ kind: 'move' }, snared, [a])).toBe('it can’t move');
    expect(why(rushA, foe('g'), [a])).toBe('it can’t hurt a');
    expect(why({ kind: 'reload', weapon: 0 }, foe('g'), [a])).toBe('nothing to reload');
    expect(why({ kind: 'cover' }, foe('g'), [a])).toBe('there’s no cover left');
  });

  it('is never worse odds alone: not cover, nor a better target', () => {
    const wall = spot('crewwall', { side: 'party' });
    const [a, c] = [fighter('a', { spot: 'crewwall', rangedAc: 30 }), fighter('c', { hp: 1 })];
    expect(why(shootA, foe('g'), [a, c], [wall])).toBeNull();
  });

  it('for magic, is what stops the spell', () => {
    const dispel = (target: string): Intent => ({
      ...{ kind: 'magic', target },
      does: { kind: 'cast', actor: 'hex', spell: 'dispel', target },
    });
    const blessed = fighter('a');
    blessed.spell.bless = 5;
    const h = mage(['dispel', 'blast']);
    expect(intentOf(on([blessed, h]), h)).toEqual(dispel('a'));
    expect(why(dispel('a'), h, [blessed])).toBeNull();
    expect(why(dispel('a'), h, [fighter('a')])).toBe('a has no spell to end');
    h.hurtRound = 1;
    expect(why(dispel('a'), h, [blessed])).toBe('too hurt this round to cast');
  });
});

describe('a spirit’s Mislead (CWN 6.2.8)', () => {
  const led = (plan: Intent | null, weapons: Combatant['weapons']) => {
    const imp = fighter('imp', { kind: 'spirit', band: 'far' });
    imp.spirit = {
      ...{ summoner: 'x', ritual: true, hitDice: 1, form: 'spirit', powers: ['mislead'] },
      ...{ level: 1, readyRound: 1, uses: {}, misleadRound: null, aura: null },
    };
    const g = foe('g', { band: 'far', weapons });
    const b = on([fighter('a'), imp, g]);
    if (plan) b.plans = { g: plan };
    autoTurn(b, low, g);
    return b.log;
  };
  const plan: Intent = { kind: 'shoot', target: 'a', weapon: 0 };
  const astray = ['imp leads g astray.', 'g moves back to far range.'];

  it('puts a foe off its plan, and it does what it still can', () => {
    expect(led(plan, [shotgun(), weapon({ loaded: 0 })])).toEqual([
      ...astray,
      'g changes plans, led astray.',
      'g reloads Heavy Pistol.',
    ]);
  });

  it('changes no plan of a foe who showed none', () => {
    expect(led(null, [shotgun()]).slice(0, 2)).toEqual(astray);
    expect(led(null, [shotgun()]).join()).not.toContain('changes plans');
  });
});
