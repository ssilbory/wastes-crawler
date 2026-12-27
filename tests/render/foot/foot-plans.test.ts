import { describe, expect, it } from 'vitest';
import type { Intent } from '../../../src/game/cwn/combat/foe-intents.ts';
import type { Plan } from '../../../src/game/cwn/combat/foe-plans.ts';
import type { Combatant } from '../../../src/game/cwn/combat/types.ts';
import type { Beat, Shown } from '../../../src/render/foot/beats.ts';
import { planMarks, plansThen, roleWords } from '../../../src/render/foot/foot-plans.ts';
import { battle, fighter, foe } from '../../game/cwn/combat/helpers.ts';
import { kit } from '../../game/cwn/combat/spell-helpers.ts';
import { ground } from './setup.ts';

const mara = fighter('mara', { name: 'Mara Vale' });
const hound = fighter('hound', { name: 'Hound spirit', kind: 'spirit' });
const names = (c: Combatant) => c.name.split(' ')[0] as string;

function mark(intent: Intent, patch: Partial<Combatant> = {}, spoiled: string | null = null) {
  const f = foe('f', { mage: kit(['stun']), ...patch });
  const marks = planMarks(new Map([['f', { intent, spoiled }]]), [mara, hound, f], names);
  return marks.get('f');
}

describe('the tag by a foe’s plate', () => {
  it('says what the foe means to do, and to whom', () => {
    expect(mark({ kind: 'shoot', target: 'mara', weapon: 0 })).toEqual({
      ...{ icon: 'shoot', tag: 'Shooting Mara', brief: 'Mara', target: 'mara' },
      words: 'Shooting Mara Vale with Heavy Pistol',
    });
    expect(mark({ kind: 'rush', target: 'mara' })).toMatchObject({
      ...{ icon: 'rush', tag: 'Rushing Mara', words: 'Rushing Mara Vale' },
    });
    expect(mark({ kind: 'reload', weapon: 0 })).toEqual({
      ...{ icon: 'reload', tag: 'Reloading', brief: 'Reload', target: null },
      words: 'Reloading Heavy Pistol',
    });
    expect(mark({ kind: 'move' })).toMatchObject({ icon: 'move', tag: 'Moving in' });
    expect(mark({ kind: 'cover' })).toMatchObject({ icon: 'cover', tag: 'Taking cover' });
  });

  it('strikes rather than rushes whom it already stands over', () => {
    const rush: Intent = { kind: 'rush', target: 'mara' };
    expect(mark(rush, { band: 'melee' })).toMatchObject({ icon: 'rush' });
    mara.band = 'melee';
    expect(mark(rush, { band: 'melee' })).toMatchObject({ icon: 'strike', tag: 'Striking Mara' });
    expect(mark(rush)).toMatchObject({ icon: 'rush' });
    mara.band = 'close';
  });

  it('names the spell in full, and a spirit to banish', () => {
    const cast = { kind: 'cast', actor: 'f', spell: 'stun', target: 'mara' } as const;
    const stun = mark({ kind: 'magic', target: 'mara', does: cast });
    expect(stun).toMatchObject({ icon: 'magic', tag: 'Casting at Mara', target: 'mara' });
    expect(stun?.words).toMatch(/^Casting \S+.* at Mara Vale$/);
    expect(stun?.words).not.toContain('undefined');
    expect(
      mark({
        ...{ kind: 'magic', target: 'hound' },
        does: { kind: 'banish', actor: 'f', spirit: 'hound' },
      }),
    ).toMatchObject({
      ...{ icon: 'magic', tag: 'Banishing Hound', words: 'Banishing Hound spirit' },
    });
  });

  it('says a spoiled plan is off, and why, and aims it at no one', () => {
    const shot: Intent = { kind: 'shoot', target: 'mara', weapon: 0 };
    expect(mark(shot, {}, 'Mara Vale is out of the fight')).toEqual({
      ...{ icon: 'spoiled', tag: 'Rethinking', brief: 'Unsure', target: null },
      words: 'Rethinking: Mara Vale is out of the fight',
    });
  });

  it('is gone once the foe is', () => {
    expect(mark({ kind: 'move' }, { status: 'dead' })).toBeUndefined();
  });
});

describe('plans in a turn being told', () => {
  const then = (patch: Partial<Shown>): Shown => ({
    ...{ side: 'party', hp: 5, status: 'up', band: 'close', cover: false, totalDefense: false },
    spot: undefined,
    ...patch,
  });
  const shot: Intent = { kind: 'shoot', target: 'mara', weapon: 0 };
  const rush: Intent = { kind: 'rush', target: 'mara' };
  const meant = (spoiled: string | null) =>
    new Map<string, Plan>([['f', { intent: shot, spoiled }]]);
  const spoiled = (plan: Intent, mara: Partial<Shown>, more: [string, Shown][] = []) => {
    const beat = { actor: 'other', plans: { f: plan, other: shot } } as unknown as Beat;
    const shown = new Map([['mara', then(mara)], ...more]);
    const plans = plansThen(beat, shown, meant(null));
    // Whoever is attacking is doing it, whatever it does to the target.
    expect(plans.get('other')?.spoiled).toBeNull();
    return plans.get('f')?.spoiled ?? null;
  };

  it('stand until a blow told so far has spoiled them', () => {
    expect(spoiled(shot, {})).toBeNull();
    expect(spoiled(shot, { status: 'mortal' })).toBe('its target is down');
    expect(spoiled({ kind: 'move' }, { status: 'mortal' })).toBeNull();
    expect(spoiled({ ...shot, target: 'late' }, {})).toBeNull();
  });

  it('can’t rush past whoever has come to melee', () => {
    const ives = (patch: Partial<Shown>): [string, Shown][] => [['ives', then(patch)]];
    expect(spoiled(rush, {}, ives({}))).toBeNull();
    expect(spoiled(rush, {}, ives({ band: 'melee', status: 'mortal' }))).toBeNull();
    expect(spoiled(rush, {}, ives({ band: 'melee', side: 'enemy' }))).toBeNull();
    expect(spoiled(rush, {}, ives({ band: 'melee' }))).toBe('the way is barred');
    expect(spoiled(rush, { band: 'melee' }, ives({ band: 'melee' }))).toBeNull();
    expect(spoiled(rush, { band: 'far' })).toBe('the way is barred');
    expect(spoiled(shot, { band: 'far' })).toBeNull();
  });

  it('stay off if the crew’s orders had spoiled them, and gone if they had ended them', () => {
    const beat = { actor: 'other', plans: { f: shot, gone: shot } } as unknown as Beat;
    const plans = plansThen(beat, new Map([['mara', then({})]]), meant('Mara is out of reach'));
    expect([...plans]).toEqual([['f', { intent: shot, spoiled: 'Mara is out of reach' }]]);
  });

  it('are gone for a machine that attacks for the crew now', () => {
    const beat = (side: Beat['side']) =>
      ({ actor: 'f', side, plans: { f: shot } }) as unknown as Beat;
    const plans = (side: Beat['side']) => [...plansThen(beat(side), new Map(), meant(null)).keys()];
    expect(plans('party')).toEqual([]);
    expect(plans('enemy')).toEqual(['f']);
  });

  it('are none in a fight that keeps none', () => {
    expect(plansThen({ actor: 'f' } as Beat, new Map(), new Map())).toEqual(new Map());
  });
});

describe('a foe’s role in words', () => {
  const b = battle([], { ground: ground() });
  const role = (fights: 'rusher' | 'shooter', leads: boolean) => ({ role: { fights, leads } });

  it('says how it fights, and whether it leads', () => {
    expect(roleWords(b, foe('f', role('shooter', true)))).toBe('Leader, fights as a shooter');
    expect(roleWords(b, foe('f', role('rusher', true)))).toBe('Leader, fights as a rusher');
    expect(roleWords(b, foe('f', role('rusher', false)))).toBe('Rusher');
    expect(roleWords(b, foe('f', role('shooter', false)))).toBe('Shooter');
  });

  it('is nothing for the crew, spirits, drones, or where there is no ground', () => {
    expect(roleWords(b, fighter('c'))).toBe('');
    expect(roleWords(b, foe('s', { kind: 'spirit' }))).toBe('');
    expect(roleWords(b, foe('d', { kind: 'drone' }))).toBe('');
    expect(roleWords(battle([]), foe('f'))).toBe('');
  });
});
