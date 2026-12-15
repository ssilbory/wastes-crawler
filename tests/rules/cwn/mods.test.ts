import { describe, expect, it } from 'vitest';
import {
  aceDriverFreeMod,
  canBuildMod,
  capModBonus,
  cyberdocFreeMod,
  maintenanceScore,
  modBill,
  modBuildDays,
  modCost,
  modFix,
  stripRefund,
  type ModTech,
} from '../../../src/rules/cwn/mods.ts';

const tech = (patch: Partial<ModTech> = {}): ModTech => ({
  fix: 1,
  drive: null,
  heal: null,
  tinker: 0,
  ...patch,
});

describe('mods (CWN 2.8.2, 2.8.3, 3.3.4, 3.4.5, 3.6.6, 3.8.2, 3.9.4)', () => {
  it('cost a share of the base cost, rounded up', () => {
    expect(modCost(7500, 25)).toBe(1875);
    expect(modCost(7500, 10)).toBe(750);
    expect(modCost(999, 25)).toBe(250);
  });

  it('need Fix, and Drive or Heal where the mod takes them', () => {
    expect(canBuildMod(tech({ drive: 0 }), { fix: 1, drive: 0 })).toBe(true);
    expect(canBuildMod(tech(), { fix: 1, drive: 0 })).toBe(false);
    expect(canBuildMod(tech({ fix: null, drive: 3 }), { fix: 1, drive: 0 })).toBe(false);
    expect(canBuildMod(tech({ fix: 0, drive: 3 }), { fix: 1, drive: 0 })).toBe(false);
    expect(canBuildMod(tech({ heal: 2 }), { fix: 1, heal: 2 })).toBe(true);
    expect(canBuildMod(tech({ heal: 1 }), { fix: 1, heal: 2 })).toBe(false);
    expect(canBuildMod(tech(), { fix: 1 })).toBe(true);
    expect(canBuildMod(tech({ fix: null }), { fix: 0 })).toBe(false);
  });

  it('count Fix one higher for Tinker 2, up to Fix-5', () => {
    expect(modFix(null, 2)).toBeNull();
    expect(modFix(1, 1)).toBe(1);
    expect(modFix(1, 2)).toBe(2);
    expect(modFix(5, 2)).toBe(5);
    expect(canBuildMod(tech({ tinker: 2 }), { fix: 2 })).toBe(true);
    expect(canBuildMod(tech({ tinker: 1 }), { fix: 2 })).toBe(false);
  });

  it('take a week per skill level, halved by an assistant and by working nothing else', () => {
    expect(modBuildDays({ fix: 2, drive: 1 }, false, false)).toBe(21);
    expect(modBuildDays({ fix: 2, drive: 1 }, true, false)).toBe(11);
    expect(modBuildDays({ fix: 2, drive: 1 }, true, true)).toBe(6);
    expect(modBuildDays({ fix: 0, drive: 0 }, false, true)).toBe(4);
    expect(modBuildDays({ fix: 1 }, false, false)).toBe(7);
    expect(modBuildDays({ fix: 2, heal: 1 }, false, false)).toBe(21);
  });

  it('are kept up to Int + Con + 3 × Fix, never below 0, and not at all without Fix', () => {
    expect(maintenanceScore(1, -1, 1)).toBe(3);
    expect(maintenanceScore(-2, -2, 0)).toBe(0);
    expect(maintenanceScore(2, 2, null)).toBe(0);
  });

  it('are kept up twice over by Tinker 1, and with Fix one higher by Tinker 2', () => {
    expect(maintenanceScore(1, -1, 1, 1)).toBe(6);
    expect(maintenanceScore(1, -1, 1, 2)).toBe(12);
    expect(maintenanceScore(0, 0, 5, 2)).toBe(30);
    expect(maintenanceScore(0, 0, null, 2)).toBe(0);
  });

  it('cost a Tinker half the dollars, and one fewer component at Tinker 2', () => {
    const price = { dollars: 2501, components: 2 };
    expect(modBill(price, 0)).toEqual(price);
    expect(modBill(price, 1)).toEqual({ dollars: 1251, components: 2 });
    expect(modBill(price, 2)).toEqual({ dollars: 1251, components: 1 });
    expect(modBill({ dollars: 10, components: 0 }, 2).components).toBe(0);
    expect(modBill(price, 0, true)).toEqual({ dollars: 0, components: 0 });
  });

  it('give Ace Driver 2 one free mod a vehicle, and Cyberdoc 2 one a patient', () => {
    expect(aceDriverFreeMod(2, false)).toBe(true);
    expect(aceDriverFreeMod(2, true)).toBe(false);
    expect(aceDriverFreeMod(1, false)).toBe(false);
    expect(cyberdocFreeMod(2, false, true)).toBe(true);
    expect(cyberdocFreeMod(2, true, true)).toBe(false);
    expect(cyberdocFreeMod(2, false, false)).toBe(false);
    expect(cyberdocFreeMod(1, false, true)).toBe(false);
  });

  it('return half their components stripped, rounded up', () => {
    expect(stripRefund(0)).toBe(0);
    expect(stripRefund(1)).toBe(1);
    expect(stripRefund(2)).toBe(1);
    expect(stripRefund(3)).toBe(2);
  });

  it('cap hit and damage bonuses, but not penalties', () => {
    expect(capModBonus(4, 3)).toBe(3);
    expect(capModBonus(2, 3)).toBe(2);
    expect(capModBonus(-2, 3)).toBe(-2);
  });
});
