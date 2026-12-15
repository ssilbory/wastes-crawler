import { describe, expect, it } from 'vitest';
import type { SpiritDesign } from '../../../../src/data/schemas/cwn/index.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import {
  callSpirit,
  dispelSpirit,
  morningSpirits,
  ritualSummon,
  spiritHitDice,
  summonEffortLeft,
  summonEffortMax,
} from '../../../../src/game/cwn/wastes/spirits.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { summoner } from '../mage-fixture.ts';
import { operator, tinyCtx } from './helpers.ts';

// vendor/cwn-srd/ 6.2.1, 6.2.3.1, 6.2.4; Sam's calls, Chrome Wastes summoners.
const wolf: SpiritDesign = {
  id: 'wolf',
  name: 'Wolf',
  form: 'physical-form-i',
  powers: ['violent-will'],
};
const ghost: SpiritDesign = { id: 'ghost', name: 'Ghost', form: 'spirit-form-i', powers: [] };
const titan: SpiritDesign = { id: 'titan', name: 'Titan', form: 'physical-form-ii', powers: [] };
const pricey: SpiritDesign = {
  id: 'pricey',
  name: 'Pricey',
  form: 'spirit-form-i',
  powers: ['curse', 'favor', 'namebearer'],
};
const fresh = (level = 1) =>
  newWastesWorld(
    tinyCtx,
    [
      summoner({ id: 's', name: 'Sid', level, designs: [wolf, ghost, titan, pricey] }),
      operator('a'),
    ],
    createRng('w'),
    true,
  );
const sid = (w: ReturnType<typeof fresh>) => nth(w.crew, 0);
const byId = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

describe('a summoner in the wastes', () => {
  it('starts with full Summoner Effort', () => {
    const w = fresh();
    expect(w.summonEffort).toEqual({ s: 1 });
    expect(summonEffortMax(tinyCtx, sid(w))).toBe(1);
    expect(summonEffortLeft(tinyCtx, { ...w, summonEffort: {} }, sid(w))).toBe(1);
  });

  it('summons by ritual: an eighth of the day and the day’s Effort (6.2.3.1)', () => {
    const w = fresh();
    expect(ritualSummon(tinyCtx, w, 's', 'nope')).toBe('no such design');
    expect(ritualSummon(tinyCtx, w, 'x', 'wolf')).toBe('no such design');
    expect(ritualSummon(tinyCtx, w, 's', 'titan')).toBe('Physical Form II needs level 5');
    expect(ritualSummon(tinyCtx, w, 's', 'pricey')).toBe('Sid needs 2 Summoner Effort and has 1');
    expect(ritualSummon(tinyCtx, w, 's', 'wolf')).toBeNull();
    expect(w.steps).toBe(1);
    expect(w.summonEffort).toEqual({ s: 0 });
    expect(w.spirits).toEqual([
      { id: 'spirit-1', summoner: 's', design: wolf, cost: 1, hp: 5, called: true },
    ]);
    expect(w.log.at(-1)).toBe("Sid summons a Wolf spirit (1 Effort until it's gone).");
    expect(spiritHitDice(tinyCtx, w, 's')).toBe(1);
    expect(ritualSummon(tinyCtx, w, 's', 'ghost')).toBe(
      "Sid can't hold more than 1 hit dice of spirits",
    );
  });

  it('can’t summon mid-encounter, inside a site, or with the day spent', () => {
    const w = fresh(3);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(ritualSummon(tinyCtx, w, 's', 'wolf')).toBe('not now');
    w.encounter = null;
    w.steps = tinyCtx.content.travel.stepsPerDay;
    expect(ritualSummon(tinyCtx, w, 's', 'wolf')).toBe('the day is spent: make camp');
  });

  it('holds the Effort until the morning after the spirit is gone, healing it each morning', () => {
    const w = fresh(3);
    ritualSummon(tinyCtx, w, 's', 'wolf');
    w.spirits = w.spirits.map((s) => ({ ...s, hp: 1 }));
    camp(tinyCtx, w, createRng('c'));
    expect(w.summonEffort).toEqual({ s: 0 });
    expect(nth(w.spirits, 0).hp).toBe(5);
    expect(callSpirit(w, 'spirit-1', false)).toBeNull();
    expect(nth(w.spirits, 0).called).toBe(false);
    expect(w.log.at(-1)).toBe('The Wolf spirit is dismissed.');
    expect(callSpirit(w, 'nope', true)).toBe('no such spirit');
    callSpirit(w, 'spirit-1', true);
    expect(w.log.at(-1)).toBe('The Wolf spirit is called.');
    expect(dispelSpirit(w, 'spirit-1')).toBeNull();
    expect(dispelSpirit(w, 'spirit-1')).toBe('no such spirit');
    expect(w.summonEffort).toEqual({ s: 0 });
    morningSpirits(tinyCtx, w);
    expect(w.summonEffort).toEqual({ s: 1 });
  });

  it('numbers its spirits past the highest', () => {
    const w = fresh(3);
    w.summonEffort = { s: 5 };
    ritualSummon(tinyCtx, w, 's', 'wolf');
    ritualSummon(tinyCtx, w, 's', 'ghost');
    expect(w.spirits.map((s) => s.id)).toEqual(['spirit-1', 'spirit-2']);
  });
});

describe('spirits through a fight', () => {
  it('bring called spirits beside their summoner, and keep their wounds', () => {
    const w = fresh(3);
    w.summonEffort = { s: 5 };
    ritualSummon(tinyCtx, w, 's', 'wolf');
    ritualSummon(tinyCtx, w, 's', 'ghost');
    callSpirit(w, 'spirit-2', false);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(b.combatants.some((c) => c.id === 'spirit-2')).toBe(false);
    const spirit = byId(b, 'spirit-1');
    expect(spirit).toMatchObject({ kind: 'spirit', hp: 5 });
    expect(byId(b, 's').summon).toMatchObject({ dayEffort: 3, effort: 3, hitDice: 2 });
    spirit.hp = 2;
    (byId(b, 's').summon as NonNullable<Combatant['summon']>).dayCommitted = 2;
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w.spirits.map((s) => [s.id, s.hp])).toEqual([
      ['spirit-1', 2],
      ['spirit-2', 5],
    ]);
    expect(w.summonEffort).toEqual({ s: 1 });
  });

  it('come back with wounds kept when they left the fight with their summoner', () => {
    const w = fresh(3);
    w.summonEffort = { s: 5 };
    ritualSummon(tinyCtx, w, 's', 'wolf');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    byId(b, 'spirit-1').hp = 3;
    byId(b, 's').status = 'fled';
    settle(b, createRng('m'));
    expect(byId(b, 'spirit-1').status).toBe('fled');
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w.crew.map((o) => o.id)).toContain('s');
    expect(w.spirits.map((s) => [s.id, s.hp])).toEqual([['spirit-1', 3]]);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(byId(beginFight(tinyCtx, w, createRng('h')), 'spirit-1')).toMatchObject({
      status: 'up',
      hp: 3,
    });
  });

  it('lose the destroyed, and every spirit of a fallen summoner', () => {
    const w = fresh(3);
    w.summonEffort = { s: 5 };
    ritualSummon(tinyCtx, w, 's', 'wolf');
    w.spirits = [...w.spirits, { ...nth(w.spirits, 0), id: 'spirit-9', hp: 0 }];
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(b.combatants.some((c) => c.id === 'spirit-9')).toBe(false);
    byId(b, 'spirit-1').status = 'destroyed';
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w.spirits.map((s) => s.id)).toEqual(['spirit-9']);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b2 = beginFight(tinyCtx, w, createRng('h'));
    byId(b2, 's').status = 'dead';
    for (const c of b2.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b2.winner = 'party';
    endFight(tinyCtx, w, b2, createRng('i'));
    expect(w.spirits).toEqual([]);
  });
});
