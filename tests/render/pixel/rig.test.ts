import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadVehicleRules } from '../../../src/data/cwn.ts';
import { BAY_HEIGHT, BAY_WIDTH } from '../../../src/render/pixel/garage.ts';
import { rigPixels, type RigLook } from '../../../src/render/pixel/rig.ts';

const rules = loadVehicleRules();
const stock = { ...rules.rig, hp: 35, maxHp: 35 };
const draw = (changes: Partial<RigLook> = {}) => Buffer.from(rigPixels({ ...stock, ...changes }));
const models = rules.rigBudget.models;
const mods = [...loadCwnSrd()['vehicle-mods'], ...rules.houseMods];

describe('garage side views', () => {
  it('gives each campaign chassis a distinct outline at the same scale', () => {
    const views = models.map((model) => draw({ model, fittings: [], mods: [] }));
    const sizes = views.map((v) => v.length);
    expect(sizes.every((size) => size === BAY_WIDTH * BAY_HEIGHT * 4)).toBe(true);
    const profiles = views.map((view) =>
      view.subarray(BAY_WIDTH * 40 * 4, BAY_WIDTH * 88 * 4).toString('hex'),
    );
    expect(new Set(profiles).size).toBe(models.length);
    expect(draw({ model: 'unknown' }).equals(draw())).toBe(true);
  });

  it('draws a kept motorcycle on a body of its own', () => {
    const bike = draw({ model: 'motorcycle', fittings: [], mods: [], hp: 10, maxHp: 10 });
    for (const model of ['truck', 'car'])
      expect(bike.equals(draw({ model, fittings: [], mods: [], hp: 10, maxHp: 10 }))).toBe(false);
  });

  it('shows each installed mod on the base chassis', () => {
    for (const model of models) {
      const blank = draw({ model, mods: [], fittings: [] });
      for (const { id } of mods) {
        expect(draw({ model, mods: [id], fittings: [] }).equals(blank), model + ' ' + id).toBe(
          false,
        );
      }
    }
  });

  it('layers factory equipment, repeated upgrades and visible fittings without changing the design', () => {
    const fittings = ['advanced-sensors', 'afterburners', 'medbay', 'armor-plating'];
    const all = mods.map((m) => m.id);
    expect(draw({ fittings: ['armor-plating'] }).equals(draw({ fittings: [] }))).toBe(false);
    for (const model of models) {
      expect(draw({ model, fittings, mods: all }).equals(draw({ model, fittings, mods: [] }))).toBe(
        false,
      );
    }
    const before = draw({ fittings, mods: all });
    expect(draw({ fittings, mods: [...all, 'drone-hub'] }).equals(before)).toBe(false);
    expect(draw({ fittings: [...fittings, 'armor-plating'], mods: all }).equals(before)).toBe(
      false,
    );
    expect(draw({ fittings, mods: all }).equals(before)).toBe(true);
    expect(draw({ mods: [] }).equals(draw())).toBe(false);
    const withoutSeats = stock.mods.filter((id) => id !== 'extra-seating');
    expect(draw({ mods: withoutSeats }).equals(draw())).toBe(false);
    expect(draw({ fittings: stock.fittings.filter((x) => x !== 'ram-plate') }).equals(draw())).toBe(
      false,
    );
  });

  it('darkens both lamps when disabled and relights them after repair', () => {
    const lamp = (x: number, hp: number) => draw({ hp })[(64 * BAY_WIDTH + x) * 4] as number;
    for (const x of [40, 198]) {
      expect(lamp(x, 0)).toBeLessThan(100);
      expect(lamp(x, 1)).toBeGreaterThan(200);
    }
  });

  it('clears damage after repair while retaining the installed equipment', () => {
    for (const model of models) {
      const look = { model, maxHp: 40, hp: 40, mods: ['engine-1', 'chassis-1'] };
      const views = [40, 39, 20, 10, 0].map((hp) => draw({ ...look, hp }).toString('hex'));
      expect(new Set(views).size, model).toBe(5);
      expect(draw(look).toString('hex')).toBe(views[0]);
      expect(draw({ ...look, mods: [] }).equals(draw(look))).toBe(false);
    }
  });
});
