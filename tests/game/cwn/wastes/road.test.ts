import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { autoResolve } from '../../../../src/game/cwn/combat/ai.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { riders } from '../../../../src/game/cwn/wastes/road-fight.ts';
import { crewSide } from '../../../../src/game/cwn/wastes/party-side.ts';
import { repairRig } from '../../../../src/game/cwn/wastes/repairs.ts';
import { chase, driveOff, run } from '../../../../src/game/cwn/wastes/road.ts';
import { camp, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 },
  weight: 1,
  bullets: { count: 1, sides: 4, modifier: 0 },
  scrap: null,
  fuel: null,
};
const snipers: WastesEncounter = {
  kind: 'npc',
  id: 'corp-or-leo-elite-sniper',
  count: 6,
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
};
const withLines = (...lines: WastesEncounter[]): WastesContext => {
  const map = nth(tiny.maps, 0);
  const content: WastesContent = {
    ...tiny,
    maps: [{ ...map, encounters: [...map.encounters, ...lines] }, nth(tiny.maps, 1)],
  };
  return { ...tinyCtx, content };
};
const ctx = withLines(bikers, snipers);
const ROAD = 2;
const FOOT = 0;
const SNIPERS = 3;
const roach = { model: 'hummingbird', fittings: [], weapons: [], hp: 5, focusGear: false };

const world = (entry = ROAD, ops = [operator('a'), operator('b', { skills: { drive: 2 } })]) => {
  const w = newWastesWorld(ctx, ops, createRng('w'));
  w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
  return w;
};

describe('lining up a road fight', () => {
  it('puts the crew in the rig, the best driver at the wheel, drones alongside', () => {
    const w = world(ROAD, [
      operator('a', { skills: {} }),
      operator('b', { drones: [roach], skills: { drive: 2 } }),
    ]);
    const side = crewSide(ctx, w, 'far', true);
    expect(side.map((c) => [c.id, c.aboard, c.driving, c.band])).toEqual([
      ['rig', null, false, 'far'],
      ['a', 'rig', false, 'far'],
      ['b', 'rig', true, 'far'],
      ['b-drone-0', null, false, 'far'],
    ]);
    expect(nth(side, 0)).toMatchObject({ name: 'The Rig', hp: 35, kind: 'vehicle' });
    w.rig.hp = 0;
    expect(crewSide(ctx, w, 'close', true).some((c) => c.kind === 'vehicle')).toBe(false);
  });

  it('puts each foe vehicle’s crew aboard it', () => {
    const ride = bikers.ride as NonNullable<WastesEncounter['ride']>;
    const foes = riders(ctx, { ...bikers, id: 'gang-member' }, ride, 2, 'close');
    expect(foes.map((c) => [c.id, c.aboard, c.driving])).toEqual([
      ['ride-0', null, false],
      ['gang-member-0', 'ride-0', true],
      ['gang-member-1', 'ride-0', false],
      ['ride-1', null, false],
      ['gang-member-2', 'ride-1', true],
      ['gang-member-3', 'ride-1', false],
    ]);
    expect(nth(foes, 0).name).toBe('Car 1');
  });

  it('fights it out, and brings the rig’s hurts back to the world', () => {
    const w = world();
    const b = beginFight(ctx, w, createRng('road'));
    expect(b.combatants.filter((c) => c.kind === 'vehicle').map((c) => c.id)).toEqual([
      'rig',
      'ride-0',
      'ride-1',
    ]);
    const rig = nth(b.combatants, 0);
    rig.hp = 20;
    for (const c of b.combatants.filter((x) => x.side === 'enemy'))
      c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
    b.winner = 'party';
    endFight(ctx, w, b, createRng('loot'));
    expect(w.rig.hp).toBe(20);
    expect(w.encounter).toBeNull();
    expect(w.log.at(-1)).toMatch(/^The crew wins, and picks up \d+ bullets/);
  });

  it('strips special components from the wrecks (1 in N each)', () => {
    const sure: WastesContext = {
      ...ctx,
      content: { ...ctx.content, salvage: { componentOdds: 1 } },
    };
    const w = world();
    const b = beginFight(sure, w, createRng('road'));
    for (const c of b.combatants.filter((x) => x.side === 'enemy'))
      c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
    b.winner = 'party';
    endFight(sure, w, b, createRng('loot'));
    expect(w.stash.components).toBe(2);
    expect(w.log.at(-1)).toBe('The crew strips 2 special components from the wrecks.');
    const one = world();
    one.encounter = { entry: ROAD, count: 1, hostile: true, scouted: false, caught: false };
    const b1 = beginFight(sure, one, createRng('road'));
    for (const c of b1.combatants.filter((x) => x.side === 'enemy'))
      c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
    b1.winner = 'party';
    endFight(sure, one, b1, createRng('loot'));
    expect(one.log.at(-1)).toBe('The crew strips 1 special component from the wrecks.');
  });

  it('recovers one share of road loot when all riders flee', () => {
    const w = world();
    const b = beginFight(ctx, w, createRng('road'));
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'fled';
    b.winner = 'party';
    const bullets = w.stash.bullets;
    endFight(ctx, w, b, createRng('loot'));
    expect(w.stash.bullets).toBeGreaterThan(bullets);
    expect(w.log.at(-1)).toMatch(/^The crew wins, and picks up [1-9]\d* bullets/);
  });

  it('counts a mounted gun’s spent rounds against the bullets', () => {
    const w = world();
    w.stash.bullets = 10;
    const b = beginFight(ctx, w, createRng('road'));
    nth(nth(b.combatants, 0).weapons, 0).loaded = 2;
    b.winner = 'party';
    endFight(ctx, w, b, createRng('loot'));
    expect(w.stash.bullets).toBeGreaterThanOrEqual(6);
  });

  it('plays out whole road fights', () => {
    for (const seed of ['r1', 'r2', 'r3']) {
      const w = world();
      const b = beginFight(ctx, w, createRng(seed));
      autoResolve(b, createRng(seed));
      endFight(ctx, w, b, createRng(seed));
      expect(w.encounter).toBeNull();
    }
  });
});

describe('running (CWN 2.6.2)', () => {
  it('can’t run from nothing, the peaceable, those who caught the rig, or in a disabled rig', () => {
    const w = world();
    w.encounter = null;
    expect(run(ctx, w, createRng('x'))).toBe('there is no one here');
    const p = world();
    (p.encounter as NonNullable<typeof p.encounter>).hostile = false;
    expect(run(ctx, p, createRng('x'))).toBe('they mean no harm: drive on');
    const c = world();
    (c.encounter as NonNullable<typeof c.encounter>).caught = true;
    expect(run(ctx, c, createRng('x'))).toBe('they have the rig: fight');
    const d = world();
    d.rig.hp = 0;
    expect(run(ctx, d, createRng('x'))).toBe('the rig is disabled');
    const o = world();
    o.over = true;
    expect(run(ctx, o, createRng('x'))).toBe('the game is over');
    expect(run(ctx, world(FOOT), createRng('x'))).toBe('they’re on foot: drive off');
  });

  it('leaves them all behind, or fights those who catch up', () => {
    const w = world();
    expect(run(ctx, w, scriptedRng([6, 6, 1, 1, 1, 1]))).toBeNull();
    expect(w.encounter).toBeNull();
    expect(w.log.at(-1)).toBe('b floors it, and the rig leaves them behind.');
    const c = world();
    expect(run(ctx, c, scriptedRng([1, 1, 6, 6, 1, 1]))).toBeNull();
    expect(c.encounter).toMatchObject({ count: 1, caught: true });
    expect(c.log.at(-1)).toBe('b floors it, but 1 of them catch the rig.');
  });

  it('gives the chase’s dice for the chase screen: the driver, the pace, each pursuer’s roll', () => {
    const w = world();
    const r = chase(ctx, w, scriptedRng([6, 6, 1, 1, 6, 6]));
    expect(r).toMatchObject({ driver: 'b', rolls: [expect.any(Number), expect.any(Number)] });
    const { pace, rolls } = r as Exclude<typeof r, string>;
    expect(rolls.filter((x) => x >= pace)).toHaveLength(w.encounter?.count ?? 0);
    expect(chase(ctx, world(FOOT), createRng('x'))).toBe('they’re on foot: drive off');
  });

  it('runs with an untrained driver too', () => {
    const w = world(ROAD, [operator('a', { skills: {} })]);
    expect(run(ctx, w, scriptedRng([6, 6, 1, 1, 1, 1]))).toBeNull();
    expect(w.encounter).toBeNull();
  });
});

describe('driving off', () => {
  it('only from foes on foot', () => {
    expect(driveOff(ctx, world(ROAD), createRng('x'))).toBe('they’re mounted: run');
    const d = world(FOOT);
    d.rig.hp = 0;
    expect(driveOff(ctx, d, createRng('x'))).toBe('the rig is disabled');
    expect(driveOff(ctx, world(FOOT, [operator('a')]), createRng('x'))).toBeNull();
  });

  it('takes a parting volley; the armor stops pistols', () => {
    const w = world(FOOT);
    (w.encounter as NonNullable<typeof w.encounter>).scouted = true;
    driveOff(ctx, w, createRng('volley'));
    expect(w.rig.hp).toBe(35);
    expect(w.encounter).toBeNull();
    expect(w.log.at(-1)).toBe('The rig drives off.');
  });

  it('can be stopped, throwing the crew out to fight on foot, or killing them', () => {
    let stopped = false;
    let lost = false;
    for (let i = 0; i < 40 && !(stopped && lost); i++) {
      const w = world(SNIPERS, [operator('a', i % 2 ? { hp: 1 } : { hp: 60, maxHp: 60 })]);
      w.rig.hp = 1;
      driveOff(ctx, w, createRng(`s${i}`));
      if (w.over) {
        lost = true;
        expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
      } else if (w.encounter?.caught) {
        stopped = true;
        expect(w.rig.hp).toBe(0);
        expect(w.log.at(-1)).toBe('The rig is stopped, and the crew must fight on foot.');
        expect(step(ctx, w, { col: 2, row: 1 }, createRng('x'))).toBe(
          'deal with the encounter first',
        );
      }
    }
    expect([stopped, lost]).toEqual([true, true]);
  });
});

describe('mending the rig (CWN 3.9.1)', () => {
  const at = (hp: number, ops = [operator('a', { skills: { fix: 1 } })], c = ctx) => {
    const w = newWastesWorld(c, ops, createRng('m'));
    w.rig.hp = hp;
    return w;
  };

  it('needs a day with the Tool Rack to get a disabled rig running', () => {
    const w = at(0);
    expect(step(ctx, w, { col: 2, row: 1 }, createRng('x'))).toBe(
      'the rig is disabled: make camp to fix it',
    );
    expect(camp(ctx, w, createRng('c'))).toBeNull();
    expect(w.rig.hp).toBe(1);
    expect(w.log).toContain('The crew spends the day getting the rig running again.');
    const bare: WastesContext = {
      ...ctx,
      rules: {
        ...ctx.rules,
        vehicles: { ...ctx.rules.vehicles, rig: { ...ctx.rules.vehicles.rig, fittings: [] } },
      },
    };
    const n = at(0, undefined, bare);
    n.position = { col: 2, row: 1 };
    repairRig(bare, n);
    expect(n.rig.hp).toBe(0);
  });

  it('mends 1 + Fix + Drive a day, for scrap', () => {
    const w = at(10);
    w.stash.scrap = 50;
    repairRig(ctx, w);
    expect([w.rig.hp, w.stash.scrap]).toEqual([12, 10]);
    expect(w.log.at(-1)).toBe('The crew mends 2 HP of the rig with 40 scrap.');
    repairRig(ctx, w);
    expect(w.log.at(-1)).toBe('The rig needs scrap for parts.');
    expect(w.rig.hp).toBe(12);
    const v = at(10);
    v.stash.scrap = 80;
    repairRig(ctx, v, { times: 2, fieldFix: false });
    expect([v.rig.hp, v.stash.scrap]).toEqual([14, 0]);
  });

  it('is free for an Ace Driver or Roamer, and stops at full', () => {
    const w = at(33, [operator('a', { skills: { drive: 1 }, foci: [{ id: 'roamer', level: 1 }] })]);
    repairRig(ctx, w);
    expect(w.rig.hp).toBe(35);
    expect(w.log.at(-1)).toBe('The crew mends 2 HP of the rig.');
    repairRig(ctx, w);
    expect(w.rig.hp).toBe(35);
  });

  it('needs someone who can fix it', () => {
    const w = at(10, [operator('a', { skills: {} })]);
    w.stash.scrap = 99;
    repairRig(ctx, w);
    expect(w.rig.hp).toBe(10);
  });
});
