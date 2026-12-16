import { describe, expect, it } from 'vitest';
import {
  advance,
  autoResolve,
  autoRound,
  autoTurn,
  bestAttack,
  playSide,
  toPartyTurn,
} from '../../../../src/game/cwn/combat/ai.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { checkWinner, endTurn, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, weapon, nth } from './helpers.ts';

describe('startBattle (CWN 2.4.2)', () => {
  it('rolls side initiative with the best Dex, PCs winning ties', () => {
    const b = startBattle(scriptedRng([3, 4]), [fighter('a', { dexModifier: 1 }), foe('t')]);
    expect(b).toMatchObject({ turn: 'party', first: 'party', round: 1, events: [] });
    expect(startBattle(scriptedRng([2, 4]), [fighter('a'), foe('t')]).first).toBe('enemy');
    // A clumsy crew's -2 counts; its drone's 0 doesn't lift it.
    const slow = [fighter('a', { dexModifier: -2 }), fighter('d', { kind: 'drone' }), foe('t')];
    expect(startBattle(scriptedRng([4, 3]), slow).log[0]).toBe(
      'Initiative: party 2, foes 3. The foes act first.',
    );
    expect(startBattle(scriptedRng([4, 3]), [foe('t')]).first).toBe('party');
  });

  it('rolls twice for an Alert party', () => {
    const b = startBattle(scriptedRng([1, 8, 7]), [fighter('a', { alert: true }), foe('t')]);
    expect(b.log[0]).toBe('Initiative: party 8, foes 7. The party act first.');
  });
});

describe('Morale and winning (CWN 5.2.1)', () => {
  it('checks once on the first death, once past half down, and the broken flee', () => {
    const t1 = foe('t1', { status: 'dead' });
    const t2 = foe('t2', { morale: 7 });
    const t3 = foe('t3', { morale: 12 });
    const b = battle([fighter('a'), t1, t2, t3]);
    checkMorale(b, scriptedRng([3, 4]));
    expect(t2.status).toBe('fled');
    expect(t3.status).toBe('up');
    checkMorale(b, scriptedRng([6, 6]));
    expect(t3.status).toBe('fled');
    checkMorale(b, scriptedRng([]));
    expect(b.moraleChecked).toEqual({ firstDeath: true, halfDown: true });
  });

  it('ends the fight when a side has no fighters standing', () => {
    const a = fighter('a');
    const t = foe('t', { status: 'fled' });
    const b = battle([a, t]);
    checkWinner(b);
    expect(b.winner).toBe('party');
    const lost = battle([
      fighter('a', { status: 'mortal' }),
      fighter('d', { kind: 'drone' }),
      foe('t'),
    ]);
    checkWinner(lost);
    expect(lost.winner).toBe('enemy');
    const still = battle([fighter('a'), foe('t')]);
    checkWinner(still);
    expect(still.winner).toBeNull();
  });
});

describe('endTurn (CWN 2.4.1, 2.5.1)', () => {
  it('passes the turn, ends the round, and counts down the dying', () => {
    const a = fighter('a', { mainUsed: true, charging: true });
    const dying = fighter('dying', { status: 'mortal', mortalRounds: 5 });
    const fresh = fighter('fresh', { status: 'mortal' });
    const t = foe('t', { mainUsed: true, totalDefense: true });
    const b = battle([a, dying, fresh, t]);
    endTurn(b);
    expect(b.turn).toBe('enemy');
    expect(t).toMatchObject({ mainUsed: false, totalDefense: false });
    endTurn(b);
    expect(b).toMatchObject({ round: 2, turn: 'party' });
    expect(a).toMatchObject({ mainUsed: false, charging: false });
    expect(dying.status).toBe('dead');
    expect(fresh).toMatchObject({ status: 'mortal', mortalRounds: 1 });
  });

  it('counts the rounds after a fall, not the round of it, and dies at the end of the sixth', () => {
    const a = fighter('a', { hp: 1 });
    const b = battle([a, fighter('b'), foe('t')]);
    hurt(b, scriptedRng([]), a, 5, false);
    expect(a).toMatchObject({ status: 'mortal', fellRound: 1 });
    for (let r = 0; r < 6; r++) {
      endTurn(b);
      endTurn(b);
      expect([b.round, a.mortalRounds]).toEqual([r + 2, r]);
    }
    endTurn(b);
    expect(a.status).toBe('mortal');
    endTurn(b);
    expect(a.status).toBe('dead');
  });

  it('does nothing once the fight is over, and stops at a win', () => {
    const b = battle([fighter('a'), foe('t')], { winner: 'party' });
    endTurn(b);
    expect(b.turn).toBe('party');
    const ends = battle([fighter('a', { status: 'mortal', mortalRounds: 5 }), foe('t')], {
      turn: 'enemy',
    });
    endTurn(ends);
    expect(ends.winner).toBe('enemy');
  });
});

describe('the AI', () => {
  it('picks the best attack it can make, or none', () => {
    const a = fighter('a', {
      weapons: [knife(), weapon(), weapon({ id: 'smg', burst: true, loaded: 20, magazine: 20 })],
    });
    const t = foe('t');
    const b = battle([a, t]);
    expect(bestAttack(b, a)).toEqual({
      kind: 'attack',
      actor: 'a',
      weapon: 2,
      target: 't',
      burst: true,
    });
    nth(a.weapons, 2).loaded = 2;
    expect(bestAttack(b, a)).toMatchObject({ burst: false });
    t.band = 'far';
    a.weapons = [knife()];
    expect(bestAttack(b, a)).toBeNull();
  });

  it('tends the dying, reloads an empty gun, and takes cover', () => {
    const a = fighter('a', { skills: { heal: 0 }, weapons: [weapon({ loaded: 0 })] });
    const down = fighter('down', { status: 'mortal' });
    const t = foe('t', { band: 'far' });
    const b = battle([a, down, t]);
    autoTurn(b, scriptedRng([6, 6]), a);
    expect(down.status).toBe('stable');
    a.mainUsed = false;
    autoTurn(b, scriptedRng([1]), a);
    expect(b.log).toContain('a reloads Heavy Pistol.');
    expect(a.cover).toBe(true);
  });

  it('does nothing once the fight is won, and keeps blade fighters out of cover', () => {
    const a = fighter('a');
    const won = battle([a, foe('t')], { winner: 'party' });
    autoTurn(won, scriptedRng([]), a);
    expect(a.mainUsed).toBe(false);
    const brawler = fighter('b', { band: 'far', weapons: [weapon(), knife()] });
    const b = battle([brawler, foe('t', { band: 'far', hp: 50 })]);
    autoTurn(b, scriptedRng([1]), brawler);
    expect(brawler.cover).toBe(false);
  });

  it('closes in with a blade, and stops when it can’t move', () => {
    const a = fighter('a', { band: 'far', weapons: [knife()] });
    const t = foe('t');
    const b = battle([a, t]);
    autoTurn(b, scriptedRng([1]), a);
    expect(a.band).toBe('melee');
    const stuck = fighter('s', { band: 'melee', weapons: [] });
    const b2 = battle([stuck, foe('x', { band: 'far' })]);
    autoTurn(b2, scriptedRng([]), stuck);
    expect(stuck.mainUsed).toBe(false);
  });

  it('flies autonomous drones on the party’s turn, then plays the foes', () => {
    const a = fighter('a', { weapons: [] });
    const d = fighter('d', {
      kind: 'drone',
      autonomous: true,
      pilot: 'a',
      weapons: [weapon({ hit: 30 })],
    });
    const t = foe('t', { hp: 1, weapons: [] });
    const t2 = foe('t2', { band: 'far', hp: 50, weapons: [] });
    const b = battle([a, d, t, t2]);
    advance(b, scriptedRng([10, 1, 1, 3, 3]));
    expect(t.status).toBe('dead');
    expect(b.turn).toBe('party');
  });

  it('leaves an autonomous drone idle with nothing in reach', () => {
    const d = fighter('d', {
      kind: 'drone',
      autonomous: true,
      weapons: [weapon({ range: { normal: 1, max: 2 } })],
    });
    const b = battle([fighter('a', { weapons: [] }), d, foe('t', { weapons: [] })]);
    advance(b, scriptedRng([]));
    expect(b.log.some((l) => l.startsWith('d '))).toBe(false);
  });

  it('plays a side and lets the foes act first when they won initiative', () => {
    const b = battle([fighter('a', { weapons: [] }), foe('t', { weapons: [] })], {
      turn: 'enemy',
      first: 'enemy',
    });
    toPartyTurn(b, scriptedRng([]));
    expect(b.turn).toBe('party');
    playSide(b, scriptedRng([]));
    expect(b).toMatchObject({ turn: 'enemy' });
  });

  it('auto-resolves a whole fight', () => {
    const b = startBattle(createRng('auto'), [
      fighter('a', { hp: 30, weapons: [weapon({ hit: 8 })], spareRounds: 99 }),
      foe('t'),
      foe('u'),
    ]);
    autoResolve(b, createRng('auto-fight'));
    expect(b.winner).not.toBeNull();
    const stalemate = battle([fighter('a', { weapons: [] }), foe('t', { weapons: [] })]);
    autoResolve(stalemate, scriptedRng([]), 3);
    expect(stalemate).toMatchObject({ winner: null, round: 4 });
  });

  it('auto-resolves a round at a time, the foes first when they won initiative', () => {
    const b = battle([fighter('a', { weapons: [] }), foe('t', { weapons: [] })], {
      turn: 'enemy',
      first: 'enemy',
    });
    expect(autoRound(b, scriptedRng([]), 2)).toBe(true);
    expect(b).toMatchObject({ round: 2, turn: 'party' });
    expect(autoRound(b, scriptedRng([]), 2)).toBe(false);
    expect(b.round).toBe(3);
    // Already over: nothing more is played.
    expect(autoRound(b, scriptedRng([]), 2)).toBe(false);
    expect(b.round).toBe(3);
    const won = battle([fighter('a'), foe('t', { status: 'dead' })], { winner: 'party' });
    expect(autoRound(won, scriptedRng([]))).toBe(false);
  });
});
