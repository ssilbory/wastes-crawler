import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { noOffroadText, offroadHint, offroadLine } from '../../src/render/pace-view.ts';
import { quartersHint, quartersLine } from '../../src/render/quarters-view.ts';
import { goesWith, NO_RACK, refitRows } from '../../src/render/refit-rows.ts';
import { payTime } from '../../src/render/guard-view.ts';
import { roomLine } from '../../src/render/garage-rows.ts';
import { takeOffPart } from '../../src/game/cwn/wastes/refit.ts';
import { createRng } from '../../src/rules/rng.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { operator } from '../game/cwn/wastes/helpers.ts';
import { atGarage, carried, design, fitting, gun } from '../game/cwn/wastes/refit-helpers.ts';
import { calm as ctx } from '../game/cwn/wastes/split-helpers.ts';

const row = (w: WastesWorld, key: string, ref = 'rig') => {
  const found = refitRows(ctx, w, ref).find((r) => r.key === key);
  if (!found) throw new Error(`no row ${key}`);
  return found;
};
const said = (changes: { name: string; before: string; after: string; over: boolean }[]) =>
  changes.map((c) => `${c.name} ${c.before}>${c.after}${c.over ? '!' : ''}`);

describe('a garage’s fittings and guns', () => {
  it('are those on the vehicle, the parts, the crew’s guns, then the shelf', () => {
    const w = atGarage([operator('vex', { name: 'Vex', inventory: [carried('combat-rifle')] })]);
    w.stash.parts = [gun('shotgun'), gun('shotgun'), fitting('cargo-space')];
    nth(w.fleet, 0).fittings = ['cargo-space', 'cargo-space'];
    const lines = refitRows(ctx, w, 'vehicle-1').map((r) => r.line);
    expect(lines.slice(0, 5)).toEqual([
      'On the car: Cargo Space ×2',
      'In parts: Shotgun ×2',
      'In parts: Cargo Space',
      'Mount Vex’s Combat Rifle',
      'Buy: Armor Plating · $5,000',
    ]);
    expect(row(w, 'buy-fitting-living-quarters', 'vehicle-1').line).toMatch(
      /^Buy: Living Quarters · \$8,000 · Living Quarters needs/,
    );
    expect(row(w, 'part-weapon-shotgun', 'vehicle-1').does).toMatchObject({
      kind: 'fit',
      from: 'parts',
      sale: { price: 50, problem: null },
    });
    expect(row(w, 'part-fitting-cargo-space').does).toMatchObject({
      sale: { price: 0, problem: 'it’s worth nothing to a garage' },
    });
    // One the crew no longer has falls back to the rig.
    expect(refitRows(ctx, w, 'vehicle-9')[0]?.line).toMatch(/^On the rig: /);
  });

  it('show the vehicle before and after, and what’s over', () => {
    const w = atGarage();
    expect(said(row(w, 'buy-fitting-armor-plating').changes)).toEqual([
      'Power 1/3>1/3',
      'Mass 14/14>17/14!',
      'Hardpoints 1/1>1/1',
      'Seats 10>10',
      'Armor 6>9',
      'HP 35>35',
    ]);
    const car = row(w, 'buy-fitting-extra-durability', 'vehicle-1');
    expect(said(car.changes).at(-1)).toBe('HP 30>38');
    expect(car.text.at(-1)).toBe('Its new hit points have to be repaired like lost ones.');
    Object.assign(nth(w.fleet, 0), { fittings: ['extra-durability'], hp: 34 });
    expect(row(w, 'on-fitting-extra-durability', 'vehicle-1').text.at(-1)).toBe(
      'Its hit points drop to 30.',
    );
    // A chassis out of upkeep gives the hit points no more, but its Mass still counts.
    Object.assign(w.rig, { mods: ['chassis-1'], factory: [], backlog: { 'chassis-1': 3 } });
    expect(said(row(w, 'on-weapon-rifle').changes)).toContain('Mass 14/17>13/17');
    expect(said(row(w, 'on-weapon-rifle').changes)).toContain('HP 35>35');
    expect(roomLine(ctx, w, 'rig')).toBe('Power 1/3 · Mass 14/17 · Hardpoints 1/1');
  });

  it('count every mod fitted in the hit points a part coming off costs', () => {
    const w = atGarage();
    const text = (key: string) => row(w, key).text.join(' ');
    // Chassis I gives the rig 5, and out of upkeep it still holds them.
    Object.assign(w.rig, { mods: ['chassis-1'], factory: [], backlog: { 'chassis-1': 3 }, hp: 40 });
    expect(text('on-weapon-rifle')).not.toMatch(/hit points/);
    expect(takeOffPart(ctx, w, gun('rifle'), createRng('hp'))).toBeNull();
    expect(w.rig.hp).toBe(40);
    // So does an Ace Driver's, while the Ace isn't aboard.
    Object.assign(w.rig, { mods: [], backlog: {}, ace: { mod: 'chassis-1', driver: 'gone' } });
    expect(text('on-fitting-ram-plate')).not.toMatch(/hit points/);
    design(w, 'truck', ['extra-durability']);
    w.rig.hp = 49;
    expect(text('on-fitting-extra-durability')).toMatch(/Its hit points drop to 40\.$/);
  });

  it('away from a garage are only what the crew has, with the reason said once', () => {
    const w = atGarage([operator('a', { inventory: [] })]);
    w.stash.parts = [gun('rifle')];
    w.position = { col: 2, row: 1 };
    const rows = refitRows(ctx, w, 'rig');
    expect(rows.map((r) => r.key).filter((k) => !k.startsWith('on-'))).toEqual([
      'part-weapon-rifle',
    ]);
    expect(rows.every((r) => r.does.problem === 'that takes a garage')).toBe(true);
    expect(rows.some((r) => r.line.includes('garage'))).toBe(false);
  });

  it('say what can’t come off and why', () => {
    const w = atGarage([operator('a', { inventory: [] })]);
    design(w, 'truck', ['hardpoint-support'], ['rifle', 'shotgun']);
    expect(row(w, 'on-fitting-hardpoint-support').line).toMatch(/ · the Truck has 1 hardpoint: /);
  });
});

describe('what the crew is warned of losing', () => {
  it('is the Tool Rack’s work and the quarters’ rest, on the rig alone', () => {
    const w = atGarage();
    expect(row(w, 'on-fitting-tool-rack').warning).toBe(NO_RACK);
    expect(row(w, 'on-fitting-living-quarters').warning).toMatch(/maximum System Strain -2 each/);
    expect(row(w, 'on-fitting-offroad-package').warning).toBe(noOffroadText(ctx));
    expect(row(w, 'on-fitting-ram-plate').warning).toBeNull();
    expect(row(w, 'on-weapon-rifle').warning).toBeNull();
    nth(w.fleet, 0).fittings = ['tool-rack', 'offroad-package'];
    expect(row(w, 'on-fitting-tool-rack', 'vehicle-1').warning).toBeNull();
    expect(row(w, 'on-fitting-offroad-package', 'vehicle-1').warning).toBeNull();
  });

  it('is someone’s only gun', () => {
    const w = atGarage([
      operator('vex', { name: 'Vex', inventory: [carried('rifle')] }),
      operator('b', { inventory: [carried('rifle', { quantity: 2 })] }),
    ]);
    expect(row(w, 'gun-vex-weapon-rifle').warning).toBe(
      'It’s Vex’s only gun. If it comes off again it goes to the crew’s parts, not back to Vex.',
    );
    expect(row(w, 'gun-b-weapon-rifle').warning).toBeNull();
    // Explosives are no gun to fall back on; a launcher is.
    const vex = nth(w.crew, 0);
    const holds = (...ids: string[]) => (vex.inventory = ids.map((id) => carried(id)));
    holds('rifle', 'demo-charge', 'land-mine-anti-pers', 'grenade-flash');
    expect(row(w, 'gun-vex-weapon-rifle').warning).toMatch(/only gun/);
    holds('rifle', 'grnd-launcher');
    expect(row(w, 'gun-vex-weapon-rifle').warning).toBeNull();
  });

  it('is what goes with a vehicle that’s sold or left', () => {
    const w = atGarage();
    expect(goesWith(ctx, w, 'vehicle-1')).toBeNull();
    Object.assign(nth(w.fleet, 0), { fittings: ['ram-plate'], weapons: ['rifle'] });
    expect(goesWith(ctx, w, 'vehicle-1')).toMatch(/for no extra money: Ram Plate, Rifle\./);
  });
});

describe('living with no quarters, in words', () => {
  it('is said of the rig, and why a small chassis can’t have them', () => {
    const w = atGarage();
    expect(quartersLine(ctx, w)).toBeNull();
    expect(payTime(ctx, w)).toBe('each morning after living costs');
    const built = (model: string, fittings: string[] = []) => ({ model, fittings, weapons: [] });
    expect(quartersHint(ctx, built('truck', ['living-quarters']))).toBeNull();
    expect(quartersHint(ctx, built('truck'))).toMatch(/no living cost to pay\.$/);
    expect(quartersHint(ctx, built('car'))).toMatch(
      / A Car can’t have them: they take a large vehicle\.$/,
    );
    design(w, 'car');
    expect(quartersLine(ctx, w)).toMatch(/^With no Living Quarters in the rig, everyone lives/);
    expect(payTime(ctx, w)).toBe('each morning');
  });

  it('is said of quarters to fit: the bill, or that another vehicle’s do nothing', () => {
    const w = atGarage();
    design(w, 'truck');
    const note = (ref: string) => row(w, 'buy-fitting-living-quarters', ref).text.at(-1);
    expect(note('rig')).toBe(
      'The crew stops living as squatters, and pays $300 each for every 30 days again.',
    );
    expect(note('vehicle-1')).toMatch(/quarters in another vehicle do nothing/);
    w.rig.design = null;
    expect(note('rig')).not.toMatch(/squatters/);
  });
});

describe('the Offroad Package, in words', () => {
  it('is missed on the rig sheet and in the designer, where a small chassis can’t have it', () => {
    const w = atGarage();
    const slow =
      'With no Offroad Package, the rig covers 2 hexes a day off the highway, not 4, and burns fuel to match.';
    expect(offroadLine(ctx, w)).toBeNull();
    const built = (model: string, fittings: string[] = []) => ({ model, fittings, weapons: [] });
    expect(offroadHint(ctx, built('truck', ['offroad-package']))).toBeNull();
    expect(offroadHint(ctx, built('truck'))).toBe(slow);
    expect(offroadHint(ctx, built('car'))).toBe(
      `${slow} A Car can’t have one: it takes a large vehicle.`,
    );
    design(w, 'car');
    expect(offroadLine(ctx, w)).toBe(slow);
  });

  it('is sold by a garage with what it does for the rig, and for nothing else', () => {
    const w = atGarage();
    design(w, 'truck');
    const buy = (ref: string) => row(w, 'buy-fitting-offroad-package', ref);
    expect(buy('rig').line).toBe('Buy: Offroad Package · $5,000');
    expect(buy('rig').text.at(-1)).toBe(
      'Off the highway, a hex takes the rig 2 eighths of a day with it, and 4 without.',
    );
    expect(buy('vehicle-1').text.at(-1)).toMatch(/^The rig sets the pace/);
    expect(buy('vehicle-1').does.problem).toBe('Offroad Package needs a bigger vehicle than a Car');
  });
});

describe('one Armor Plating on a vehicle (a house limit)', () => {
  it('is what the garage says and allows', () => {
    const w = atGarage();
    design(w, 'truck', ['armor-plating']);
    const second = row(w, 'buy-fitting-armor-plating');
    expect(second.does.problem).toBe("Armor Plating can't go on this Truck again");
    expect(second.text[0]).toMatch(/of any size can apply this fitting once\. \(A house limit/);
    expect(second.text.join(' ')).not.toMatch(/twice|three times/);
  });
});
