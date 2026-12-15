import { describe, expect, it } from 'vitest';
import type {
  CwnArmor,
  CwnWeapon,
  Cyberware,
  Drone,
  FittedMod,
} from '../../../src/data/schemas/cwn/index.ts';
import {
  buildableMods,
  focusLevel,
  listPrice,
  modMisfit,
  modTech,
  playedMods,
  type ModTarget,
} from '../../../src/game/cwn/gear-mods.ts';
import { cwn, rules } from './fixture.ts';

const find = <T extends { id: string }>(xs: readonly T[], id: string) =>
  xs.find((x) => x.id === id) as T;
const weapon = (id: string, mods: FittedMod[] = []): ModTarget => ({
  kind: 'weapon',
  item: find<CwnWeapon>(cwn.weapons, id),
  mods,
});
const armor = (id: string, mods: FittedMod[] = []): ModTarget => ({
  kind: 'armor',
  item: find<CwnArmor>(cwn.armor, id),
  mods,
});
const cyber = (id: string): ModTarget => ({
  kind: 'cyber',
  item: find<Cyberware>(cwn.cyberware, id),
  mods: [],
});
const misfit = (t: ModTarget, id: string) => modMisfit(cwn, rules.mods, t, id);

describe('gear mods (CWN 2.8.2, 3.3.4, 3.4.5, 3.6.6, 3.8.2)', () => {
  it('read a tech’s Fix, Drive, Heal, and Tinker level', () => {
    expect(modTech({ skills: { fix: 2, heal: 0 }, foci: [{ id: 'tinker', level: 2 }] })).toEqual({
      fix: 2,
      drive: null,
      heal: 0,
      tinker: 2,
    });
    expect(focusLevel({ foci: [] }, 'tinker')).toBe(0);
  });

  it('leave mods with a combat action out of what can be built', () => {
    const ids = (kind: 'weapon' | 'armor' | 'drone' | 'cyber') =>
      buildableMods(cwn, rules.mods, kind).map((m) => m.id);
    const played = (kind: 'weapon' | 'armor') => playedMods(cwn, rules.mods, kind).map((m) => m.id);
    expect(played('weapon')).toEqual(expect.arrayContaining(['shock-burst', 'thermal-charge']));
    expect(played('armor')).toContain('biostabilizing');
    expect(ids('weapon')).toEqual(
      played('weapon').filter((id) => id !== 'shock-burst' && id !== 'thermal-charge'),
    );
    expect(ids('armor')).toEqual(played('armor').filter((id) => id !== 'biostabilizing'));
    expect(ids('drone')).toEqual(playedMods(cwn, rules.mods, 'drone').map((m) => m.id));
    expect(ids('cyber')).toEqual(playedMods(cwn, rules.mods, 'cyber').map((m) => m.id));
  });

  it('list the played mods of each kind with their skills and price', () => {
    const of = (kind: 'weapon' | 'armor' | 'drone' | 'cyber', id: string) =>
      playedMods(cwn, rules.mods, kind).find((m) => m.id === id);
    expect(of('weapon', 'customized')).toMatchObject({
      name: 'Customized',
      needs: { fix: 1 },
      percent: null,
      dollars: 1000,
      components: 0,
    });
    expect(of('armor', 'trauma-dampers')).toMatchObject({ needs: { fix: 3 }, components: 1 });
    expect(of('drone', 'redundant-systems')).toMatchObject({
      needs: { fix: 2, drive: 2 },
      percent: 50,
      components: 1,
    });
    expect(of('drone', 'boosted-engine')?.components).toBe(0);
    expect(of('cyber', 'tailored-interface')).toMatchObject({
      needs: { fix: 1, heal: 3 },
      percent: 30,
      components: 1,
    });
    expect(playedMods(cwn, rules.mods, 'drone').map((m) => m.id)).not.toContain('quick-launch');
  });

  it('price flat mods flat and shared ones on the base cost, rounded up', () => {
    const [w] = playedMods(cwn, rules.mods, 'weapon');
    const d = playedMods(cwn, rules.mods, 'drone').find((m) => m.id === 'boosted-engine');
    expect(listPrice(w as never, 999)).toEqual({ dollars: 5000, components: 0 });
    expect(listPrice(d as never, 999)).toEqual({ dollars: 250, components: 0 });
  });

  it('fit weapons by category, once each', () => {
    expect(misfit(weapon('rifle'), 'nope')).toBe('no such mod');
    expect(misfit(weapon('rifle'), 'shock-burst')).toBe('no such mod');
    expect(misfit(weapon('rifle'), 'customized')).toBeNull();
    expect(misfit(weapon('rifle', [{ id: 'customized' }]), 'customized')).toBe(
      'the Rifle already has Customized',
    );
    expect(misfit(weapon('rifle'), 'savage-impact')).toBe('Savage Impact doesn’t fit a Rifle');
    expect(misfit(weapon('knife'), 'savage-impact')).toBeNull();
  });

  it('fit armor suits, after the mod they need', () => {
    const accessory = cwn.armor.find((a) => a.kind === 'accessory') as CwnArmor;
    expect(misfit({ kind: 'armor', item: accessory, mods: [] }, 'customized')).toBe(
      'Customized goes on a suit, not an accessory',
    );
    expect(misfit(armor('street-leathers'), 'trauma-dampers')).toBe(
      'Trauma Dampers needs Absorption Pads first',
    );
    expect(
      misfit(armor('street-leathers', [{ id: 'absorption-pads' }]), 'trauma-dampers'),
    ).toBeNull();
    expect(misfit(armor('street-leathers'), 'customized')).toBeNull();
  });

  it('fit drones, and cyber systems as each mod’s text says', () => {
    const drone = { kind: 'drone', item: cwn.drones[0] as Drone, mods: [] } as const;
    expect(misfit(drone, 'heavy-plating')).toBeNull();
    expect(misfit(cyber('gunlink'), 'targeting-processor')).toBeNull();
    expect(misfit(cyber('cybereyes'), 'targeting-processor')).toBe(
      'Targeting Processor doesn’t fit Cybereyes (pair)',
    );
    expect(misfit(cyber('full-body-conversion'), 'low-maintenance')).toBe(
      'Low Maintenance doesn’t fit Full Body Conversion',
    );
    expect(misfit(cyber('gunlink'), 'low-maintenance')).toBeNull();
    // Gunlink's 1 System Strain is too little for Tailored Interface.
    expect(misfit(cyber('gunlink'), 'tailored-interface')).toBe(
      'Tailored Interface doesn’t fit Gunlink',
    );
  });
});
