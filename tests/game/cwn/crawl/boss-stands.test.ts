import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn, finishTurn, settle } from '../../../../src/game/cwn/combat/ai.ts';
import { escape } from '../../../../src/game/cwn/combat/driving.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { applySpell } from '../../../../src/game/cwn/combat/spell-effects.ts';
import type { Combatant, MageKit } from '../../../../src/game/cwn/combat/types.ts';
import { board, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import { beginCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { rungOf } from '../../../../src/game/cwn/crawl/ladder.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { foe, nth } from '../combat/helpers.ts';
import { caster, high, low, prep, s } from '../combat/spell-helpers.ts';
import { ctx, operator } from '../wastes/helpers.ts';

// Sam's call (docs/rules-adaptation.md, Chrome Wastes: Boss ladder): a ladder boss never runs.

/** A rung's fight as it starts, with a mage in the crew. */
function bossFight(rung: string) {
  const { guards, site } = rungOf(ctx, rung);
  const w = newWastesWorld(ctx, [operator('a')], createRng('stand'), true);
  w.crawl = {
    site,
    level: 0,
    at: { x: 0, y: 0 },
    facing: 'n',
    minutes: 0,
    alerted: false,
    seen: {},
    hacker: null,
    link: null,
    raid: null,
    fight: { key: null, foes: guards, sentry: null, rung, count: 2 },
  } satisfies WastesWorld['crawl'];
  const b = beginCrawlFight(ctx, w, createRng('b'));
  const mage = caster(['emotion', 'arson']);
  b.combatants.push(mage);
  b.turn = 'party';
  const boss = nth(
    b.combatants.filter((c) => c.id === 'boss'),
    0,
  );
  const minions = b.combatants.filter((c) => c.side === 'enemy' && c !== boss && !c.spirit);
  return { b, boss, guards: minions, mage };
}
const car = (id: string) => {
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, {
    model: 'car',
    fittings: [],
    weapons: [],
  });
  return vehicleCombatant(ctx.data, stats, [], stats.hp, id, id, 'enemy');
};

describe.each(['razor', 'orc-warboss'])('a ladder boss (%s)', (rung) => {
  it('stands when the group’s Morale breaks, and its guards still run', () => {
    const { b, boss, guards } = bossFight(rung);
    for (const c of [boss, ...guards]) c.morale = 2;
    nth(guards, 0).status = 'dead';
    settle(b, high);
    expect([boss.status, nth(guards, 1).status, b.winner]).toEqual(['up', 'fled', null]);
    expect(b.log).toContain(`${boss.name} won’t run.`);
  });

  it('counts among the fallen that make its guards check Morale', () => {
    const { b, boss, guards } = bossFight(rung);
    for (const c of guards) c.morale = 2;
    boss.status = 'dead';
    settle(b, high);
    expect(guards.map((c) => c.status)).toEqual(['fled', 'fled']);
  });

  it('is afraid, but stays, under a fear spell', () => {
    const { b, boss, guards } = bossFight(rung);
    for (const c of [boss, ...guards]) c.morale = 2;
    const faces = [1, 6, 6, 1, 6, 6, 1, 6, 6];
    act(b, s(faces), { kind: 'cast', actor: 'm', spell: 'emotion', target: 'boss', day: true });
    expect([boss.status, ...guards.map((c) => c.status)]).toEqual(['up', 'fled', 'fled']);
    expect(b.log).toContain(`${boss.name} is afraid, but won’t run.`);
  });

  it('loses the turn to a command to flee, then fights on', () => {
    const { b, boss } = bossFight(rung);
    b.turn = 'enemy';
    boss.spell.compelled = 'flee';
    const { length } = b.events ?? [];
    autoTurn(b, low, boss);
    expect([boss.status, boss.mainUsed, boss.spell.compelled]).toEqual(['up', true, null]);
    expect(b.events ?? []).toHaveLength(length);
    expect(b.log).toContain(`${boss.name} won’t run, but loses the turn fighting it.`);
  });

  it('stays when a spirit whispers to it alone', () => {
    const { b, boss, guards } = bossFight(rung);
    for (const c of guards) c.status = 'dead';
    b.moraleChecked = { firstDeath: true, halfDown: true };
    b.combatants = b.combatants.filter((c) => c.side === 'party' || !c.spirit);
    const spirit = foe('sp', {
      name: 'Hush',
      side: 'party',
      kind: 'spirit',
      morale: null,
      weapons: [],
      spirit: {
        summoner: 'a',
        ritual: true,
        hitDice: 1,
        form: 'spirit',
        powers: ['spirit-whispers'],
        level: 3,
        readyRound: 1,
        uses: {},
        misleadRound: null,
        aura: null,
      } as unknown as Combatant['spirit'],
    });
    b.combatants.push(spirit);
    b.first = 'enemy';
    finishTurn(b, low);
    expect(b.log).toContain(`Hush whispers to ${boss.name}.`);
    expect(boss.spell.compelled).toBe('flee');
    b.turn = 'enemy';
    autoTurn(b, low, boss);
    expect([boss.status, b.winner]).toEqual(['up', null]);
  });

  it('burns in a frenzy where its fear of fire would drive it off', () => {
    const { b, boss, mage } = bossFight(rung);
    Object.assign(boss, { hp: 500, maxHp: 500 });
    boss.zombie = { undead: false, infects: false, fearsFire: true, frenzy: false };
    applySpell({
      b,
      rng: s([20], low),
      caster: mage,
      mage: mage.mage as MageKit,
      spell: prep('arson'),
      target: boss,
      day: false,
      order: 'flee',
    });
    expect([boss.status, boss.zombie.frenzy]).toEqual(['up', true]);
    expect(b.log.at(-1)).toBe(`${boss.name} burns and comes on in a frenzy.`);
  });

  it('keeps its vehicle in the fight, and climbs out of a wreck', () => {
    const { b, boss } = bossFight(rung);
    Object.assign(boss, { hp: 500, maxHp: 500 });
    const [mine, other] = [car('mine'), car('other')];
    board(mine, [boss]);
    b.combatants.push(mine, other);
    escape(b, mine);
    expect([mine.status, boss.status]).toEqual(['up', 'up']);
    expect(b.log.at(-1)).toBe(`${boss.name} won’t run: mine stays in the fight.`);
    hurt(b, high, mine, mine.hp, false);
    expect([mine.status, boss.status, boss.aboard]).toEqual(['destroyed', 'up', null]);
    expect(b.log).toContain(`${boss.name} crawls out of the wreck.`);
  });
});

describe('the same stat lines away from the ladder', () => {
  it('still check Morale: only the boss is marked', () => {
    for (const rung of [...ctx.ladder.rungs, ...ctx.ladder.magic.rungs].filter((r) => r.boss)) {
      const { b, boss } = bossFight(rung.id);
      expect(boss.boss).toBe(true);
      expect(b.combatants.filter((c) => c.boss)).toEqual([boss]);
    }
  });
});
