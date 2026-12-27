import { describe, expect, it } from 'vitest';
import { loadChromeFigures } from '../../../src/data/cwn.ts';
import { recordBlow } from '../../../src/game/cwn/combat/events.ts';
import type { Battle, Combatant } from '../../../src/game/cwn/combat/types.ts';
import { bringWaves } from '../../../src/game/cwn/combat/waves.ts';
import { beatsOf, shownAt, snapshot } from '../../../src/render/foot/beats.ts';
import { plansThen } from '../../../src/render/foot/foot-plans.ts';
import { footFighters } from '../../../src/render/foot/foot-view.ts';
import { cwn } from '../../game/cwn/fixture.ts';
import { battle, fighter, foe, nth } from '../../game/cwn/combat/helpers.ts';
import { ground } from './setup.ts';

// Those who come into a fight with the order or the round that a turn is told from.
const cast = { figures: loadChromeFigures(), npcs: cwn.npcs, looks: new Map() };
const focus = { actor: null, target: null, hands: {}, recent: new Map() };

/** What the screen draws at each beat, as FootFight.tsx puts it together. */
function told(b: Battle, before: ReturnType<typeof snapshot>) {
  const meant = new Map(
    Object.entries(b.plans ?? {}).map(([id, intent]) => [id, { intent, spoiled: null }]),
  );
  const beats = beatsOf(b, 0, before);
  return beats.map((beat, n) => {
    const then = shownAt(b, beats, n, before);
    const all = footFighters(b, cast, focus, then, plansThen(beat, then, meant));
    return { beat, all, one: (id: string) => all.find((f) => f.id === id) };
  });
}
const spirit = (patch: Partial<Combatant> = {}) =>
  fighter('wolf', { name: 'Wolf', kind: 'spirit', hp: 6, maxHp: 6, ...patch });

describe('someone who came in just before the first attack told', () => {
  it('is there to be aimed at and hurt: a spirit called up by the last order', () => {
    const [mara, one, two] = [fighter('mara'), foe('one'), foe('two')];
    const b = battle([mara, one, two], { ground: ground() });
    const before = snapshot(b);
    const wolf = spirit();
    b.combatants.push(wolf);
    b.plans = { two: { kind: 'shoot', target: 'wolf', weapon: 0 } };
    recordBlow(b, 'miss', one, mara);
    recordBlow(b, 'hit', two, wolf, 6);
    Object.assign(wolf, { hp: 0, status: 'destroyed' });
    const [first, last] = told(b, before);
    expect(first?.one('wolf')).toMatchObject({ hp: 6, fate: '', side: 'party' });
    expect(first?.one('two')?.plan).toMatchObject({ tag: 'Shooting Wolf', target: 'wolf' });
    expect(last?.one('wolf')).toMatchObject({ hp: 0, fate: 'wrecked' });
    expect(last?.beat.text).toMatch(/^two shoots Wolf for 6\. Wolf is /);
  });

  it('is there to attack: a wave that acts first in its round', () => {
    const [mara, one] = [fighter('mara'), foe('one')];
    const late = foe('late', { hp: 7, maxHp: 9 });
    const b = battle([mara, one], {
      ground: ground(),
      waves: [{ round: 1, combatants: [late] }],
    });
    const before = snapshot(b);
    recordBlow(b, 'miss', mara, one);
    bringWaves(b);
    recordBlow(b, 'miss', late, mara);
    const [first, last] = told(b, before);
    // Not before they came.
    expect(first?.one('late')).toBeUndefined();
    expect(last?.one('late')).toMatchObject({ hp: 7, fate: '' });
  });

  it('stands on the side it was on: a machine hacked by the last order, or seized back', () => {
    const [mara, bot] = [fighter('mara'), foe('bot', { kind: 'machine' })];
    const b = battle([mara, bot, foe('one')], { ground: ground() });
    const before = snapshot(b);
    bot.side = 'party';
    recordBlow(b, 'miss', nth(b.combatants, 2), bot);
    bot.side = 'enemy';
    recordBlow(b, 'miss', bot, mara);
    expect(told(b, before).map((x) => x.one('bot')?.side)).toEqual(['party', 'enemy']);
  });

  it('attacks for the side it was on: a drone seized after it fired', () => {
    const [mara, one, drone] = [fighter('mara'), foe('one'), fighter('drone', { kind: 'drone' })];
    const b = battle([mara, one, drone], { ground: ground() });
    const before = snapshot(b);
    recordBlow(b, 'miss', drone, one);
    drone.side = 'enemy';
    recordBlow(b, 'miss', drone, mara);
    expect(beatsOf(b, 0, before).map((x) => x.side)).toEqual(['party', 'enemy']);
  });

  it('never stops the telling, though no one knows whom a plan is for', () => {
    const [mara, one] = [fighter('mara'), foe('one')];
    const b = battle([mara, one], { ground: ground() });
    const before = snapshot(b);
    b.plans = { one: { kind: 'shoot', target: 'nobody', weapon: 0 } };
    recordBlow(b, 'miss', one, mara);
    expect(told(b, before)[0]?.one('one')?.plan).toBeNull();
  });
});
