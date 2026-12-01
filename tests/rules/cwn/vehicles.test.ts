import { describe, expect, it } from 'vitest';
import {
  canHarmVehicle,
  canRepairVehicle,
  catchesUp,
  chaseRoll,
  crashOutcome,
  damageThroughArmor,
  fieldFix,
  ramDamage,
  repairCost,
  repairPerDay,
  tankDays,
  vehicleAc,
  wreckDamage,
} from '../../../src/rules/cwn/vehicles.ts';
import { weaponSize } from '../../../src/rules/cwn/drones.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('vehicle combat (CWN 2.4.8)', () => {
  it('adds Drive to a moving vehicle’s AC, and takes 4 from a stationary one', () => {
    expect(vehicleAc(11, true, 2)).toBe(13);
    expect(vehicleAc(11, true, null)).toBe(11);
    expect(vehicleAc(11, false, 2)).toBe(7);
  });

  it('takes Armor off the damage, never below zero', () => {
    expect(damageThroughArmor(27, 6)).toBe(21);
    expect(damageThroughArmor(4, 6)).toBe(0);
  });

  it('halves a plated rammer’s ram damage after Armor, rounding down (Sam’s call, Ram Plate)', () => {
    expect(ramDamage(30, 6, false)).toBe(24);
    expect(ramDamage(30, 6, true)).toBe(12);
    expect(ramDamage(35, 6, true)).toBe(14);
    expect(ramDamage(4, 6, true)).toBe(0);
  });

  it('lets only some weapons harm armored vehicles', () => {
    const rifle = { category: 'firearm', vsMachines: false };
    const amr = { category: 'heavy', vsMachines: true };
    const mortar = { category: 'heavy', vsMachines: false };
    expect(canHarmVehicle('none', rifle)).toBe(true);
    expect(canHarmVehicle('heavy-only', rifle)).toBe(false);
    expect(canHarmVehicle('heavy-only', mortar)).toBe(true);
    expect(canHarmVehicle('heavy-only', { category: 'vehicle', vsMachines: false })).toBe(true);
    expect(canHarmVehicle('tank', mortar)).toBe(false);
    expect(canHarmVehicle('tank', amr)).toBe(true);
  });

  it('reads crash saves and wreck damage', () => {
    expect(crashOutcome(true, true)).toBe('unhurt');
    expect(crashOutcome(true, false)).toBe('half-hp');
    expect(crashOutcome(false, true)).toBe('half-hp');
    expect(crashOutcome(false, false)).toBe('mortally-wounded');
    expect(wreckDamage(18, false)).toBe(18);
    expect(wreckDamage(17, true)).toBe(8);
  });

  it('sizes vehicle-only guns as heavy', () => {
    expect(weaponSize('vehicle', null)).toBe('heavy');
  });
});

describe('vehicle chases (CWN 2.6.2)', () => {
  it('rolls 2d6 plus Drive, Dex, Speed, and modifiers, -1 untrained', () => {
    expect(chaseRoll(scriptedRng([3, 4]), 1, 1, 1, 2)).toBe(12);
    expect(chaseRoll(scriptedRng([3, 4]), null, 0, 0)).toBe(6);
  });

  it('catches up on a roll at or over the pace', () => {
    expect(catchesUp(9, 9)).toBe(true);
    expect(catchesUp(8, 9)).toBe(false);
  });
});

describe('repairing and running vehicles (CWN 3.9.1, house rules)', () => {
  it('needs Fix-0 or Drive-1, and mends 1 + Fix + Drive a day', () => {
    expect(canRepairVehicle(0, null)).toBe(true);
    expect(canRepairVehicle(null, 1)).toBe(true);
    expect(canRepairVehicle(null, 0)).toBe(false);
    expect(canRepairVehicle(null, null)).toBe(false);
    expect(repairPerDay(1, 2)).toBe(4);
    expect(repairPerDay(null, 0)).toBe(1);
    expect(repairPerDay(0, null)).toBe(1);
  });

  it('charges $200 a point unless the mechanic scrounges', () => {
    expect(repairCost(5, false)).toBe(1000);
    expect(repairCost(5, true)).toBe(0);
  });

  it('gets a disabled vehicle to 1 HP with a field fix', () => {
    expect(fieldFix(0)).toBe(1);
    expect(fieldFix(7)).toBe(7);
  });

  it('runs a day on a tank, three with Supplementary Tanks', () => {
    const fuel = { tankDays: 1, supplementaryTankDays: 3 };
    expect(tankDays(false, fuel)).toBe(1);
    expect(tankDays(true, fuel)).toBe(3);
  });
});
