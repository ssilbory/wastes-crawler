import { describe, expect, it } from 'vitest';
import {
  autonomousAttackBonus,
  canPilot,
  canRepair,
  chargeHours,
  controlSecure,
  droneSkill,
  fitsHardpoint,
  hardpointSize,
  pilotedAttackBonus,
  remoteControlCapacity,
  sparePartsCost,
  weaponSize,
} from '../../../src/rules/cwn/drones.ts';

describe('drone guns (CWN 3.8.1)', () => {
  it('sizes guns by Encumbrance, and heavy weapons as heavy', () => {
    expect(weaponSize('firearm', 1)).toBe('pistol');
    expect(weaponSize('firearm', 2)).toBe('rifle');
    expect(weaponSize('firearm', 4)).toBe('heavy');
    expect(weaponSize('heavy', 1)).toBe('heavy');
    expect(weaponSize('firearm', null)).toBe('pistol');
  });

  it('sizes hardpoints by the drone’s base Encumbrance', () => {
    expect(hardpointSize(3)).toBe('pistol');
    expect(hardpointSize(5)).toBe('rifle');
    expect(hardpointSize(null)).toBe('heavy');
    expect(fitsHardpoint('pistol', 'rifle')).toBe(true);
    expect(fitsHardpoint('heavy', 'rifle')).toBe(false);
  });
});

describe('flying drones (CWN 3.8.0, 3.8.4)', () => {
  const pilot = {
    attackBonus: 1,
    drive: 1,
    program: 2,
    intDexModifier: 1,
    controlBoard: true,
    cranialJack: false,
  };

  it('needs Drive-0', () => {
    expect(canPilot(0)).toBe(true);
    expect(canPilot(null)).toBe(false);
  });

  it('adds the better of Drive or Program and Int or Dex, less 2 on a board without a jack', () => {
    expect(pilotedAttackBonus(pilot)).toBe(1 + 2 + 1 - 2);
    expect(pilotedAttackBonus({ ...pilot, cranialJack: true })).toBe(4);
    expect(pilotedAttackBonus({ ...pilot, controlBoard: false, program: null })).toBe(3);
  });

  it('attacks autonomously at +2, plus Drive or Program with targeting logic', () => {
    expect(autonomousAttackBonus(false, 1, 2)).toBe(2);
    expect(autonomousAttackBonus(true, 1, 2)).toBe(4);
    expect(autonomousAttackBonus(true, 1, null)).toBe(3);
  });

  it('caps the drone’s skills at the pilot’s Drive', () => {
    expect(droneSkill(4, 0)).toBe(0);
    expect(droneSkill(1, 2)).toBe(1);
    expect(droneSkill(null, 2)).toBeNull();
  });

  it('commands 1 + Drive drones with a Remote Control Unit', () => {
    expect(remoteControlCapacity(2)).toBe(3);
  });

  it('charges an hour per Encumbrance, six at most, and is secure to a kilometer', () => {
    expect(chargeHours(3)).toBe(3);
    expect(chargeHours(null)).toBe(6);
    expect(chargeHours(8)).toBe(6);
    expect(controlSecure(1000)).toBe(true);
    expect(controlSecure(1001)).toBe(false);
  });

  it('prices spare parts at a quarter and repairs with Fix-0', () => {
    expect(sparePartsCost(5000)).toBe(1250);
    expect(canRepair(0)).toBe(true);
    expect(canRepair(null)).toBe(false);
  });
});
