import { describe, expect, it } from 'vitest';
import { takeVehicle } from '../../src/game/cwn/crawl/raid-camp.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { driveInRows, driveLine, leadRows, raidDo } from '../../src/render/raid-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { scriptedThen } from '../helpers/scripted-rng.ts';
import { byCamp, featuresOf, JACKALS, raiding } from '../game/cwn/crawl/raid-helpers.ts';
import { ctx, kept, operator } from '../game/cwn/wastes/helpers.ts';

const town = (at = { col: 2, row: 12 }) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('rows'));
  w.position = at;
  w.stash.bullets = 500;
  return w;
};

describe('camp leads in town', () => {
  it('price each lead, and tell what a bought one showed', () => {
    const w = town();
    const [jackals] = leadRows(ctx, w);
    expect(jackals).toEqual({
      key: JACKALS,
      name: "The Chrome Jackals' camp",
      line: "The Chrome Jackals' camp · $100",
      detail: 'The lead tells where the camp is, what it has parked, and about how many hold it.',
      problem: null,
    });
    w.leads = [JACKALS];
    expect(leadRows(ctx, w)[0]).toMatchObject({
      line: "The Chrome Jackals' camp · known",
      detail: expect.stringMatching(
        /^At 16,4, with a motorcycle parked and about (9|10|11) holding it\.$/,
      ),
      problem: 'The crew already knows where it is.',
    });
    w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 4, ran: true } };
    expect(leadRows(ctx, w)[0]?.detail).toMatch(
      /^At 16,4, with its vehicle driven off and about \d+ holding it\.$/,
    );
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(leadRows(ctx, w)[0]?.line).toBe("The Chrome Jackals' camp · taken");
  });
});

describe('the drive to the rig', () => {
  it('reads the hexes and the fuel in tenths, what it holds rounded down', () => {
    const w = raiding();
    expect(driveLine(ctx, w)).toBeNull();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.at = (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at;
    takeVehicle(ctx, w, scriptedThen([6, 6, 1, 1], createRng('x')));
    (crawl.raid?.ride as { fuel: number }).fuel = 0.26;
    (w.away as { fuel: number }).fuel = 0;
    expect(driveLine(ctx, w)).toBe('1 hex to the rig: 0.5 fuel of 0.2');
    (w.away as { fuel: number }).fuel = 3;
    (w.away as { rigAt: { col: number; row: number } }).rigAt = { col: 16, row: 6 };
    expect(driveLine(ctx, w)).toBe('2 hexes to the rig: 1.0 fuel of 3.2');
    (w.away as { rigAt: { col: number; row: number } }).rigAt = { col: 3, row: 15 };
    w.leads = [...w.leads, 'rust-saints-yard'];
    expect(driveLine(ctx, w)).toBe('No way to the rig keeps clear of the camps.');
  });
});

describe('driving into a camp', () => {
  const beside = () => {
    const w = town({ col: 15, row: 4 });
    w.leads = [JACKALS];
    return w;
  };

  it('offers each held camp beside the crew, with who goes in and why it can’t', () => {
    const w = beside();
    expect(driveInRows(ctx, w)).toEqual([
      {
        key: JACKALS,
        name: "The Chrome Jackals' camp",
        detail: expect.stringMatching(
          /^At 16,4, with a motorcycle parked and about \d+ holding it\.$/,
        ) as string,
        who: 'The rig goes in alone.',
        problem: null,
      },
    ]);
    w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 5, fault: false }), driver: 'a' }];
    expect(driveInRows(ctx, w)[0]).toMatchObject({
      who: 'The crew fights from the car.',
      problem: expect.stringMatching(/wheel/) as string,
    });
    w.crew.push(operator('b'));
    expect(driveInRows(ctx, w)[0]).toMatchObject({
      who: 'The rig and the car fight side by side.',
      problem: null,
    });
    w.rig.fuel = w.rig.spare = 0;
    expect(driveInRows(ctx, w)[0]?.problem).toMatch(/^[A-Z].*fuel.*\.$/);
    w.position = { col: 2, row: 12 };
    expect(driveInRows(ctx, w)).toEqual([]);
  });

  it('names no one going in for a party on foot', () => {
    const w = byCamp();
    expect(driveInRows(ctx, w)[0]).toMatchObject({
      who: null,
      problem: 'The party is on foot: raid the camp on foot, or bring a vehicle.',
    });
  });

  it('says on the encounter card how the camp comes at the crew', () => {
    const w = beside();
    expect(raidDo(ctx, w)).toBeNull();
    w.encounter = { entry: 0, count: 6, hostile: true, scouted: false, caught: true };
    expect(raidDo(ctx, w)).toBeNull();
    w.encounter.raid = JACKALS;
    expect(raidDo(ctx, w)).toBe(
      "hold the Chrome Jackals' camp, and come at the rig in waves, the first in their motorcycle.",
    );
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran: true };
    expect(raidDo(ctx, w)).toBe("hold the Chrome Jackals' camp, and come at the rig in waves.");
    const party = byCamp();
    party.encounter = { ...w.encounter };
    expect(raidDo(ctx, party)).toMatch(/come at the party in waves/);
  });
});
