import { describe, expect, it } from 'vitest';
import {
  careKey,
  livingStrain,
  maintainCyber,
  payLiving,
} from '../../../../src/game/cwn/wastes/care.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tinyCtx } from './helpers.ts';

const chromed = (complication: string | null = null, skills: Record<string, number> = { fix: 0 }) =>
  operator('a', { skills, cyber: [{ id: 'skinmod', complication }] });

describe('living in the rig (CWN 3.2.1, 3.9.2)', () => {
  it('is slum living, middle class for an Ace Driver or Roamer, squatting if unpaid', () => {
    const w = newWastesWorld(
      tinyCtx,
      [operator('a'), operator('r', { foci: [{ id: 'roamer', level: 1 }] })],
      createRng('l'),
    );
    expect(livingStrain(tinyCtx, w, nth(w.crew, 0))).toBe(-1);
    expect(livingStrain(tinyCtx, w, nth(w.crew, 1))).toBe(0);
    w.day = 31;
    payLiving(tinyCtx, w);
    expect(w.living).toEqual({ paidThrough: 30, squatting: true });
    expect(livingStrain(tinyCtx, w, nth(w.crew, 1))).toBe(-2);
    payLiving(tinyCtx, w);
    expect(w.log.filter((l) => l.includes('squats'))).toHaveLength(1);
    w.stash.scrap = 100;
    payLiving(tinyCtx, w);
    expect(w.living).toEqual({ paidThrough: 60, squatting: false });
    expect(w.stash.scrap).toBe(40);
    payLiving(tinyCtx, w);
    expect(w.stash.scrap).toBe(40);
  });
});

describe('cyber maintenance (CWN 3.6.4)', () => {
  it('comes due a month after a new game, two for Wired’s cyber', () => {
    const w = newWastesWorld(
      tinyCtx,
      [
        chromed(),
        operator('b', {
          edges: ['wired', 'on-target'],
          cyber: [{ id: 'skinmod', complication: null }],
        }),
      ],
      createRng('m'),
    );
    expect(w.cyberCare).toEqual({
      'a:skinmod': { due: 31, malfunction: null },
      'b:skinmod': { due: 61, malfunction: null },
    });
  });

  it('spends 5% of the base cost in supplies with a Fix-0 or Heal-0 hand, monthly', () => {
    const w = newWastesWorld(tinyCtx, [chromed()], createRng('m'));
    w.stash.supplies = 20;
    w.day = 31;
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.stash.supplies).toBe(7);
    expect(w.cyberCare[careKey('a', 'skinmod')]).toEqual({ due: 61, malfunction: null });
  });

  it('turns neglected cyber bad until someone keeps it up', () => {
    const w = newWastesWorld(tinyCtx, [chromed()], createRng('m'));
    w.day = 31;
    maintainCyber(tinyCtx, w, scriptedRng([3]));
    expect(w.cyberCare['a:skinmod']).toEqual({ due: 31, malfunction: 'loud' });
    expect(w.log.at(-1)).toBe("a's Skinmod goes unmaintained and turns loud.");
    maintainCyber(tinyCtx, w, scriptedRng([]));
    w.stash.supplies = 13;
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.cyberCare['a:skinmod']).toEqual({ due: 61, malfunction: null });
    expect(w.log.at(-1)).toBe("a's Skinmod works again.");
  });

  it('wants it twice as often if Fussy, and Fix-1 or Heal-1 if Complicated', () => {
    const fussy = newWastesWorld(tinyCtx, [chromed('fussy')], createRng('m'));
    fussy.cyberCare = {};
    maintainCyber(tinyCtx, fussy, scriptedRng([]));
    expect(fussy.cyberCare['a:skinmod']).toEqual({ due: 16, malfunction: null });
    const hard = newWastesWorld(tinyCtx, [chromed('complicated')], createRng('m'));
    hard.stash.supplies = 99;
    hard.day = 31;
    maintainCyber(tinyCtx, hard, scriptedRng([12]));
    expect(hard.cyberCare['a:skinmod']?.malfunction).toBe('petty-annoyance');
    const skilled = newWastesWorld(tinyCtx, [chromed('complicated', { heal: 1 })], createRng('m'));
    skilled.stash.supplies = 99;
    skilled.day = 31;
    maintainCyber(tinyCtx, skilled, scriptedRng([]));
    expect(skilled.stash.supplies).toBe(86);
  });

  it('runs each night at camp, and the Frail don’t heal', () => {
    const w = newWastesWorld(
      tinyCtx,
      [operator('a', { hp: 1 }), operator('b', { hp: 1 })],
      createRng('m'),
    );
    w.frail = [{ id: 'b', tried: false }];
    camp(tinyCtx, w, createRng('c'));
    expect(w.crew.map((o) => o.hp)).toEqual([2, 1]);
  });
});
