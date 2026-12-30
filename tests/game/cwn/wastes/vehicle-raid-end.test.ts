import { describe, expect, it } from 'vitest';
import { raidCamp } from '../../../../src/game/cwn/crawl/raid-camp.ts';
import { driveIn } from '../../../../src/game/cwn/wastes/drive-in.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { driveHome } from '../../../../src/game/cwn/wastes/ride-home.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp, JACKALS } from '../crawl/raid-helpers.ts';
import { BESIDE, beside, CAMP, fight, inCar, limited, WRECK } from './drive-in-helpers.ts';
import { ctx } from './helpers.ts';
import { withCaptive } from './passenger-helpers.ts';
import { away } from './split-helpers.ts';

describe('the end of a vehicle raid', () => {
  it('takes the camp on a win: spoils, loot, experience, and a wreck', () => {
    const w = beside();
    fight(w, 'party');
    expect(w.hideouts[JACKALS]).toEqual({
      taken: true,
      defendersLeft: 0,
      ran: false,
      wrecked: true,
    });
    expect(w.position).toEqual(CAMP);
    expect(w.encounter).toBeNull();
    expect(w.log).toContain("The Chrome Jackals' camp is the crew’s; its motorcycle is a wreck.");
    expect(w.log.at(-1)).toBe("The crew earns 1 experience for taking the Chrome Jackals' camp.");
    expect(w.fleet).toEqual([]);
    expect(w.foes['npc:veteran-gang-bruiser']).toEqual({ met: 1, beaten: 1 });
  });

  it('charts the land round the camp once it is won', () => {
    const w = beside();
    w.explored = {};
    fight(w, 'party');
    expect(w.explored[w.map]).toEqual(expect.arrayContaining(['16,4', '17,4']));
  });

  it('siphons the camp’s vehicle only as a wreck', () => {
    const fuel = (ran: boolean, car?: Parameters<typeof fight>[4]) => {
      const w = beside();
      w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran };
      w.rig.spare = 0;
      fight(w, 'party', [], false, car);
      return w.rig.spare;
    };
    expect(fuel(false) - fuel(true)).toBe(1);
    expect(fuel(false, {})).toBe(fuel(true));
    expect(fuel(false, { status: 'fled' })).toBe(fuel(true));
  });

  it('names no wreck when the vehicle was driven off, and a party takes it', () => {
    const w = inCar();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran: true };
    fight(w, 'party');
    expect(w.log).toContain("The Chrome Jackals' camp is the party’s.");
  });

  it('leaves the camp held, those beaten gone, when the crew gets away', () => {
    const w = beside();
    fight(w, 'enemy', ['veteran-gang-bruiser-0'], true);
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 5, ran: false });
    expect(w.log.at(-1)).toBe("The Chrome Jackals' camp still holds.");
    expect(w.fleet).toEqual([]);
    expect(w.position).toEqual(BESIDE);
    expect(w.over).toBe(false);
  });

  it('lets the camp fall when no defender is left, the crew driven off', () => {
    const w = beside();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 1, ran: false };
    fight(w, 'enemy', ['veteran-gang-bruiser-0'], true);
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: false });
    expect(w.log.at(-1)).toBe("The Chrome Jackals' camp falls: none of its defenders is left.");
    expect(w.position).toEqual(BESIDE);
  });

  it('moves jobs on from the camp’s hex once it is won', () => {
    const w = withCaptive(beside());
    w.explored = {};
    fight(w, 'party');
    expect(Object.values(w.explored).flat()).not.toEqual([]);
  });

  it('counts the defenders beaten in a fight lost, and the crew is beaten', () => {
    const w = beside();
    driveIn(ctx, w, JACKALS);
    const b = beginFight(ctx, w, createRng('fight'));
    const npcs = b.combatants.filter((c) => c.side === 'enemy' && c.kind === 'npc');
    for (const c of [...npcs.slice(0, 2), ...b.combatants.filter((c) => c.side === 'party')])
      Object.assign(c, { status: 'dead', hp: 0 });
    b.winner = 'enemy';
    endFight(ctx, w, b, createRng('after'));
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: false });
    expect(w.over).toBe(true);
  });
});

describe('a camp only some of whose defenders come out', () => {
  const ran = 'The rest of the defenders run.';

  it('falls when they are beaten: the rest run, and leave no spoils', () => {
    const spoils = (left: number, by = ctx) => {
      const w = beside();
      w.hideouts[JACKALS] = { taken: false, defendersLeft: left, ran: false };
      fight(w, 'party', [], false, WRECK, by);
      expect(w.hideouts[JACKALS]).toMatchObject({ taken: true, defendersLeft: 0 });
      expect(w.log.includes(ran)).toBe(left > 4);
      expect(w.log.at(-1)).toMatch(/earns 1 experience for taking/);
      return w.log.find((l) => l.startsWith('The crew wins'));
    };
    expect(spoils(6, limited(4))).toBe(spoils(4));
  });

  it('keeps those who stayed back when the crew gets away, and sends as many out again', () => {
    const w = beside();
    const two = ['veteran-gang-bruiser-0', 'veteran-gang-bruiser-1'];
    fight(w, 'enemy', two, true, {}, limited(4));
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: false });
    expect(w.log).not.toContain(ran);
    expect(driveIn(limited(4), w, JACKALS)).toBeNull();
    expect(w.encounter?.count).toBe(4);
  });

  it('meets a raid on foot with everyone left', () => {
    const w = byCamp();
    expect(raidCamp(limited(4), w)).toBeNull();
    expect(w.crawl?.raid?.pool).toBe(6);
  });
});

describe('the camp’s vehicle after the fight', () => {
  it('joins the kept vehicles of a crew that won with it still running, in bad shape', () => {
    const w = beside();
    fight(w, 'party', [], false, {});
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: false });
    expect(w.log).toContain("The Chrome Jackals' camp is the crew’s.");
    expect(w.log.at(-1)).toBe('The motorcycle is theirs, if it will run.');
    const [ride, ...others] = w.fleet;
    expect(others).toEqual([]);
    expect(ride).toMatchObject({ model: 'motorcycle', fault: true, driver: null });
    // 1d4 tenths of its 10 HP.
    expect(ride?.hp).toBeGreaterThanOrEqual(1);
    expect(ride?.hp).toBeLessThanOrEqual(4);
    expect(ride?.fuel).toBeGreaterThan(0);
  });

  it('is in no better shape than the fight left it', () => {
    const hps = Array.from({ length: 8 }, (_, i) => {
      const w = beside();
      driveIn(ctx, w, JACKALS);
      const b = beginFight(ctx, w, createRng('fight'));
      for (const c of b.combatants.filter((x) => x.side === 'enemy'))
        Object.assign(c, c.id === 'ride-0' ? { hp: 2 } : { status: 'dead', hp: 0 });
      b.winner = 'party';
      endFight(ctx, w, b, createRng(`shape-${i}`));
      return w.fleet[0]?.hp;
    });
    expect(new Set(hps)).toEqual(new Set([1, 2]));
  });

  it('is towed to the rig by a party in its own vehicle, from beside the camp or its own hex', () => {
    for (const from of [BESIDE, CAMP]) {
      const w = inCar();
      Object.assign(w, { position: { ...from }, steps: 0 });
      fight(w, 'party', [], false, {});
      expect(w.log).toContain("The Chrome Jackals' camp is the party’s.");
      expect(w.position).toEqual(CAMP);
      expect(w.fleet).toHaveLength(1);
      expect(away(w).ride).toMatchObject({ model: 'motorcycle', fault: true });
      expect(driveHome(ctx, w, createRng('home'))).toBeNull();
      expect(w.away).toBeNull();
      expect(w.fleet.map((v) => v.model)).toEqual(['car', 'motorcycle']);
    }
  });

  it('is gone if it got away from a crew that won', () => {
    const w = beside();
    fight(w, 'party', [], false, { status: 'fled' });
    expect(w.log).toContain("The Chrome Jackals' camp is the crew’s; its motorcycle got away.");
    expect(w.hideouts[JACKALS]).toMatchObject({ taken: true, ran: true });
    expect(w.fleet).toEqual([]);
  });

  it('stays with a camp that still holds if it got away or was left running', () => {
    for (const status of ['up', 'fled'] as const) {
      const w = beside();
      fight(w, 'enemy', [], true, { status });
      expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 6, ran: false });
    }
  });

  it('stays wrecked at a camp that still holds, for the next vehicle raid', () => {
    const w = beside();
    fight(w, 'enemy', ['veteran-gang-bruiser-0'], true, WRECK);
    const left = { taken: false, defendersLeft: 5, ran: false, wrecked: true };
    expect(w.hideouts[JACKALS]).toEqual(left);
    expect(w.log.at(-1)).toBe("The Chrome Jackals' camp still holds, its motorcycle wrecked.");
    const b = fight(w, 'party');
    expect(b.combatants.some((c) => c.side === 'enemy' && c.kind === 'vehicle')).toBe(false);
    expect(b.first).toBe('enemy');
    expect(w.log).toContain(
      "The rig drives into the Chrome Jackals' camp: 5 × Veteran Gang Bruiser come at it.",
    );
    expect(w.log).toContain("The Chrome Jackals' camp is the crew’s.");
    expect(w.hideouts[JACKALS]).toEqual({ ...left, taken: true, defendersLeft: 0 });
    expect(w.fleet).toEqual([]);
  });

  it('is not there for a raid on foot once wrecked', () => {
    const w = byCamp();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 6, ran: false, wrecked: true };
    expect(raidCamp(ctx, w)).toBeNull();
    expect(w.crawl?.raid?.runnerAt).toBeNull();
  });
});
