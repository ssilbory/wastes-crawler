import { describe, expect, it } from 'vitest';
import type { Machine } from '../../src/data/schemas/cwn/index.ts';
import { machineCombatant } from '../../src/game/cwn/combat/foes.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { foeStats, knownCwnFoes } from '../../src/render/cwn-foes-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { ctx, operator } from '../game/cwn/wastes/helpers.ts';

// The Chrome Wastes Known foes panel, the fantasy bestiary's equivalent.
const known = (keys: string[]) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('k'));
  keys.forEach((k, i) => (w.foes[k] = { met: i + 2, beaten: i + 1 }));
  return knownCwnFoes(ctx, w);
};

describe('known foes', () => {
  it('lists each kind met, in order, with its counts and its numbers from the content', () => {
    expect(known(['npc:gang-member', 'machine:feral-roach', 'sentry:sentry-rifle'])).toEqual([
      {
        key: 'npc:gang-member',
        name: 'Gang Member',
        met: 2,
        beaten: 1,
        stats:
          'HP 5, Soak 3, AC 13 ranged, 12 melee, Trauma Target 6, Heavy Pistol +1 for 1d8, Knife +1 for 1d4, Morale 8, save 15+',
      },
      {
        key: 'machine:feral-roach',
        name: 'Feral Roach',
        met: 3,
        beaten: 2,
        stats: 'HP 8, AC 13, Trauma Target 6, Bite +2 for 1d2, Morale 6',
      },
      {
        key: 'sentry:sentry-rifle',
        name: 'Sentry gun',
        met: 4,
        beaten: 3,
        stats: 'HP 12, AC 14, Trauma Target 8, Rifle +2 for 1d10+2, never breaks',
      },
    ]);
  });

  it('keeps a foe’s numbers back until the crew has beaten one, with no Know check', () => {
    const w = newWastesWorld(ctx, [operator('a')], createRng('k'));
    w.foes['machine:feral-roach'] = { met: 2, beaten: 0 };
    w.foes['boss:razor'] = { met: 1, beaten: 0 };
    expect(knownCwnFoes(ctx, w)).toEqual([
      { key: 'machine:feral-roach', name: 'Feral Roach', met: 2, beaten: 0, stats: null },
      { key: 'boss:razor', name: 'Razor Kane', met: 1, beaten: 0, stats: null },
    ]);
    w.foes['machine:feral-roach'].beaten = 1;
    expect(knownCwnFoes(ctx, w)[0]?.stats).toBe(
      'HP 8, AC 13, Trauma Target 6, Bite +2 for 1d2, Morale 6',
    );
  });

  it('names a boss by name, and tells creatures’ magic, spirits, undeath, and attacks', () => {
    const stats = known([
      'boss:razor',
      'boss:dragon',
      'creature:cannibal-zombie',
      'creature:petty-mage',
      'creature:street-summoner',
      'creature:vr-overseer',
    ]).map((f) => `${f.name}: ${f.stats}`);
    expect(stats).toEqual([
      'Razor Kane: HP 30, Soak 5, AC 16 ranged, 14 melee, Trauma Target 7, Heavy Pistol +9 for 1d8, never breaks, save 12+',
      'Cinderjaw: HP 45, Soak 5, AC 18, Trauma Target 8, Claws and bite +12 ×4 for 1d10+5, never breaks, save 10+',
      'Cannibal Zombie: HP 9, AC 10, Trauma Target 6, Bite +1 for 1d3, undead, Morale 12, save 17+',
      'Hedge Mage: HP 9, AC 10, Trauma Target 6, Light Pistol +1 for 1d6, casts Blast, Stun, Morale 8, save 14+',
      'Street Summoner: HP 9, AC 10, Trauma Target 6, Light Pistol +1 for 1d6, summons Hound, Morale 8, save 14+',
      'VR Overseer: HP 36, Soak 10, AC 13, Trauma Target 8, Automatic Rifle +9 ×2 for 2d8+2, Advanced Sword +9 ×2 for 1d10+2, Morale 12, save 11+',
    ]);
  });

  it('leaves out foes whose content is gone, and the Warden’s core, which has no boss', () => {
    const gone = ['npc', 'machine', 'creature', 'sentry', 'boss'].map((k) => `${k}:gone`);
    expect(known([...gone, 'boss:warden'])).toEqual([]);
  });

  it('signs a negative attack bonus', () => {
    const m = ctx.content.machines.find((x) => x.id === 'feral-roach') as Machine;
    const c = machineCombatant(ctx.data, ctx.rules.drones, m, 0, 'close');
    c.weapons = c.weapons.map((w) => ({ ...w, hit: -1 }));
    expect(foeStats(c)).toContain('Bite -1 for 1d2');
  });
});
