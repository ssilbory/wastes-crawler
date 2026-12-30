import { describe, expect, it } from 'vitest';
import { loadWastes } from '../src/data/cwn.ts';
import { fleetProblems } from '../src/data/fleet-check.ts';
import { FleetRulesSchema } from '../src/data/schemas/cwn/index.ts';
import { cwn } from './game/cwn/fixture.ts';

describe('the vehicles garages sell', () => {
  const { fleet } = loadWastes();

  it('are real, unrestricted models, each listed once', () => {
    expect(fleet.models).toEqual(['motorcycle', 'car', 'truck']);
    expect(fleetProblems(cwn, { fleet })).toEqual([]);
    const models = ['car', 'apc', 'zip', 'car', 'zip'];
    expect(fleetProblems(cwn, { fleet: { ...fleet, models } })).toEqual([
      'fleet: car is listed twice',
      "fleet: apc isn't sold openly",
      'fleet: zip is listed twice',
      'fleet: unknown vehicle zip',
    ]);
  });

  it('can’t be left out', () => {
    expect(FleetRulesSchema.safeParse(fleet).success).toBe(true);
    expect(FleetRulesSchema.safeParse({ ...fleet, models: [] }).success).toBe(false);
  });
});
