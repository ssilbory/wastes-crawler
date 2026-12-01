import { describe, expect, it } from 'vitest';
import {
  canBuildMod,
  maintenanceScore,
  modBuildDays,
  modCost,
} from '../../../src/rules/cwn/mods.ts';

describe('vehicle mods (CWN 2.8.2, 2.8.3, 3.9.4)', () => {
  it('cost a share of the base cost, rounded up', () => {
    expect(modCost(7500, 25)).toBe(1875);
    expect(modCost(7500, 10)).toBe(750);
    expect(modCost(999, 25)).toBe(250);
  });

  it('need both Fix and Drive at the mod’s levels', () => {
    const mod = { fix: 1, drive: 0 };
    expect(canBuildMod(1, 0, mod)).toBe(true);
    expect(canBuildMod(1, null, mod)).toBe(false);
    expect(canBuildMod(null, 3, mod)).toBe(false);
    expect(canBuildMod(0, 3, mod)).toBe(false);
  });

  it('take a week per skill level, halved by an assistant and by working nothing else', () => {
    expect(modBuildDays({ fix: 2, drive: 1 }, false, false)).toBe(21);
    expect(modBuildDays({ fix: 2, drive: 1 }, true, false)).toBe(11);
    expect(modBuildDays({ fix: 2, drive: 1 }, true, true)).toBe(6);
    expect(modBuildDays({ fix: 0, drive: 0 }, false, true)).toBe(4);
  });

  it('are kept up to Int + Con + 3 × Fix, never below 0, and not at all without Fix', () => {
    expect(maintenanceScore(1, -1, 1)).toBe(3);
    expect(maintenanceScore(-2, -2, 0)).toBe(0);
    expect(maintenanceScore(2, 2, null)).toBe(0);
  });
});
