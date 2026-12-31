import { describe, expect, it } from 'vitest';
import { takeVehicle } from '../../src/game/cwn/crawl/raid-camp.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { driveInRows, driveLine, leadRows, raidDo } from '../../src/render/raid-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { scriptedThen } from '../helpers/scripted-rng.ts';
import { byCamp, campOf, featuresOf, JACKALS, raiding } from '../game/cwn/crawl/raid-helpers.ts';
import { limited } from '../game/cwn/wastes/drive-in-helpers.ts';
import { ctx, kept, operator } from '../game/cwn/wastes/helpers.ts';
import { away } from '../game/cwn/wastes/split-helpers.ts';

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
      /^At 16,4, with its vehicle driven off and about [345] holding it\.$/,
    );
    w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 4, ran: false, wrecked: true } };
    expect(leadRows(ctx, w)[0]?.detail).toMatch(/^At 16,4, with its vehicle wrecked and about /);
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(leadRows(ctx, w)[0]).toMatchObject({
      line: "The Chrome Jackals' camp · taken",
      detail: 'At 16,4. The camp has fallen.',
    });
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
          /^At 16,4, with a motorcycle parked and about \d+ holding it\. All of them come out to fight\.$/,
        ) as string,
        who: 'The rig goes in alone.',
        cost: expect.stringMatching(
          /^The drive takes 2 eighths of the day and \d\.\d fuel\.$/,
        ) as string,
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
    expect(driveInRows(ctx, w)[0]).toMatchObject({
      cost: null,
      problem: expect.stringMatching(/^[A-Z].*fuel.*\.$/) as string,
    });
    w.position = { col: 2, row: 12 };
    expect(driveInRows(ctx, w)).toEqual([]);
  });

  it('names an APC as one', () => {
    const w = beside();
    Object.assign(w, {
      map: 'deep-wastes',
      position: { col: 12, row: 10 },
      leads: ['saltmen-fort'],
    });
    expect(driveInRows(ctx, w)[0]?.detail).toMatch(/^At 12,9, with an APC parked and about /);
    w.encounter = { entry: 0, count: 19, hostile: true, scouted: false, caught: true };
    w.encounter.raid = 'saltmen-fort';
    expect(raidDo(ctx, w)).toMatch(/in waves, the first of them in their APC\. Two of them /);
  });

  it('says about how many come out where some stay back, as roughly as how many hold it', () => {
    const w = beside();
    const told = () => driveInRows(limited(6), w)[0]?.detail.match(/about \d+/gi) ?? [];
    const [hold, come] = told().map((t) => Number(t.slice(6))) as [number, number];
    expect(hold - come).toBe(4);
    expect(Math.abs(come - 6)).toBeLessThanOrEqual(1);
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 6, ran: false };
    expect(told()).toHaveLength(1);
  });

  it('warns of the rifles that will be turned on the vehicles, as many as will be there', () => {
    const w = beside();
    const SAINTS = 'rust-saints-yard';
    const { col, row } = campOf(SAINTS).hideout;
    Object.assign(w, { position: { col, row }, leads: [SAINTS] });
    const two = 'Two of them carry anti-materiel rifles, which punch through a vehicle’s armor.';
    const one =
      'One of them carries an anti-materiel rifle, which punches through a vehicle’s armor.';
    const told = (count: number, by = ctx) => {
      w.encounter = { entry: 0, count, hostile: true, scouted: false, caught: true };
      w.encounter.raid = SAINTS;
      const card = raidDo(by, w) as string;
      w.encounter = null;
      w.hideouts = { [SAINTS]: { taken: false, defendersLeft: count, ran: false } };
      return [driveInRows(by, w)[0]?.detail as string, card];
    };
    for (const text of told(5)) expect(text.endsWith(`. ${two}`), text).toBe(true);
    for (const text of told(2)) expect(text.endsWith(`. ${one}`), text).toBe(true);
    // The last one left drives the car.
    for (const text of told(1)) expect(text).not.toMatch(/rifle/);
    const guns = (count: number) => {
      const heavy = { weapon: 'hvy-machine-gun', count };
      const maps = ctx.content.maps.map((m) => ({
        ...m,
        hideouts: m.hideouts.map((h) => (h.drive ? { ...h, drive: { ...h.drive, heavy } } : h)),
      }));
      return { ...ctx, content: { ...ctx.content, maps } };
    };
    expect(told(5, guns(3))[1]).toMatch(/3 of them carry hvy machine guns, which punch /);
    expect(told(5, guns(1))[1]).toMatch(/One of them carries a hvy machine gun, which punches /);
  });

  it('names no one going in where nothing the group has can drive', () => {
    const w = byCamp();
    w.fleet = [kept({ model: 'car', hp: 0, fuel: 5, fault: false })];
    away(w).vehicle = 'vehicle-1';
    expect(driveInRows(ctx, w)[0]?.who).toBeNull();
    const stuck = beside();
    stuck.rig.hp = 0;
    expect(driveInRows(ctx, stuck)[0]?.who).toBeNull();
  });

  it('names no one going in for a party on foot', () => {
    const w = byCamp();
    expect(driveInRows(ctx, w)[0]).toMatchObject({
      who: null,
      problem: 'The party is on foot: raid the camp on foot, or bring a vehicle.',
    });
  });

  it('counts one eighth of the day as one', () => {
    const travel = { ...ctx.content.travel, offroadSteps: 1 };
    const quick = { ...ctx, content: { ...ctx.content, travel } };
    expect(driveInRows(quick, beside())[0]?.cost).toMatch(/^The drive takes 1 eighth of the day /);
  });

  it('says a drive from the camp’s own hex is free', () => {
    const w = byCamp();
    w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 5, fault: false }), driver: 'b' }];
    away(w).vehicle = 'vehicle-1';
    expect(driveInRows(ctx, w)[0]?.cost).toBe('The drive takes no time or fuel.');
  });

  it('says on the encounter card how the camp comes at the crew', () => {
    const w = beside();
    expect(raidDo(ctx, w)).toBeNull();
    w.encounter = { entry: 0, count: 6, hostile: true, scouted: false, caught: true };
    expect(raidDo(ctx, w)).toBeNull();
    w.encounter.raid = JACKALS;
    expect(raidDo(ctx, w)).toBe(
      "come at the rig from the Chrome Jackals' camp all at once, the first of them in their motorcycle.",
    );
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran: true };
    expect(raidDo(ctx, w)).toBe("come at the rig from the Chrome Jackals' camp all at once.");
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran: false, wrecked: true };
    expect(raidDo(ctx, w)).toBe("come at the rig from the Chrome Jackals' camp all at once.");
    const party = byCamp();
    party.encounter = { ...w.encounter };
    expect(raidDo(ctx, party)).toMatch(
      /^come at the party from the Chrome Jackals' camp all at once/,
    );
    w.encounter = { ...w.encounter, count: 13, raid: 'mallrats-hideout' };
    expect(raidDo(ctx, w)).toMatch(
      /^come at the rig from the Mallrats' hideout in waves, the first of them in their car\. Two of them carry /,
    );
  });
});
