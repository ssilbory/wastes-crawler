import { describe, expect, it } from 'vitest';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import {
  castHealInjury,
  effortLeft,
  effortMax,
  morningMagic,
  prepare,
  strainRoom,
  usesOf,
} from '../../../../src/game/cwn/wastes/magic.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import type { Battle, Combatant, MageKit } from '../../../../src/game/cwn/combat/types.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { mage } from '../mage-fixture.ts';
import { operator, tinyCtx } from './helpers.ts';

// vendor/cwn-srd/ 6.1.1, 6.1.3.1, 6.1.3.5, 2.5.2; Sam's calls, Chrome Wastes mages.
const crew = () => [mage({ id: 'm', name: 'Mox', level: 3 }), operator('a')];
const fresh = () => newWastesWorld(tinyCtx, crew(), createRng('w'), true);
const m = (w: ReturnType<typeof fresh>) => nth(w.crew, 0);
const byId = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

describe('a mage in the wastes', () => {
  it('starts the game with full Effort and no Strain', () => {
    const w = fresh();
    expect(w.effort).toEqual({ m: 1 });
    expect(w).toMatchObject({ strain: {}, spellUses: {} });
    expect(effortMax(tinyCtx, m(w))).toBe(1);
    expect(effortLeft(tinyCtx, { ...w, effort: {} }, m(w))).toBe(1);
  });

  it('gets Effort back, eases a point of Strain, and forgets the day’s uses each morning', () => {
    const w = fresh();
    w.effort = { m: 0 };
    w.strain = { m: 2, a: 1 };
    w.spellUses = { 'm:haste': 1 };
    camp(tinyCtx, w, createRng('c'));
    expect(w).toMatchObject({ effort: { m: 1 }, strain: { m: 1 }, spellUses: {} });
    morningMagic(tinyCtx, w);
    expect(w.strain).toEqual({});
  });

  it('has room for Strain up to Con, less the rig’s slum living and what it holds (2.5.2)', () => {
    const w = fresh();
    // Con 11, -1 for slum living in the rig.
    expect(strainRoom(tinyCtx, w, m(w))).toBe(10);
    w.strain = { m: 12 };
    expect(strainRoom(tinyCtx, w, m(w))).toBe(0);
  });

  it('changes prepared spells only with no Effort committed', () => {
    const w = fresh();
    expect(prepare(tinyCtx, w, 'x', [])).toBe('no such operator');
    expect(prepare(tinyCtx, w, 'm', ['curse'])).toBe("Mox hasn't learned curse");
    expect(prepare(tinyCtx, w, 'm', ['stun', 'heal-injury'])).toBeNull();
    expect(m(w).prepared).toEqual(['stun', 'heal-injury']);
    expect(w.log.at(-1)).toBe('Mox prepares stun, heal-injury.');
    expect(prepare(tinyCtx, w, 'm', [])).toBeNull();
    expect(w.log.at(-1)).toBe('Mox prepares no spells.');
    w.effort = { m: 0 };
    expect(prepare(tinyCtx, w, 'm', ['stun'])).toBe('Mox has Effort committed: wait for morning');
  });

  it('casts Heal Injury between fights for the day’s Effort (6.1.3.5)', () => {
    const w = fresh();
    expect(castHealInjury(tinyCtx, w, scriptedRng([]), 'm', 'x')).toBe('no such operator');
    expect(castHealInjury(tinyCtx, w, scriptedRng([]), 'm', 'a')).toBe(
      "Mox hasn't prepared Heal Injury",
    );
    w.crew = w.crew.map((o) => (o.id === 'm' ? { ...o, prepared: ['heal-injury'] } : o));
    expect(castHealInjury(tinyCtx, w, scriptedRng([]), 'm', 'a')).toBe("a isn't hurt");
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: 1 } : o));
    w.strain = { a: 99 };
    expect(castHealInjury(tinyCtx, w, scriptedRng([]), 'm', 'a')).toBe(
      "a can't bear more System Strain",
    );
    w.strain = {};
    w.frail = [{ id: 'a', tried: false }];
    expect(castHealInjury(tinyCtx, w, scriptedRng([6]), 'm', 'a')).toBeNull();
    expect(nth(w.crew, 1).hp).toBe(Math.min(nth(w.crew, 1).maxHp, 7));
    expect(w).toMatchObject({ effort: { m: 0 }, strain: { a: 1 }, frail: [] });
    expect(w.log.at(-1)).toMatch(/Mox heals a for 6, and their Frailty with it\./);
    expect(castHealInjury(tinyCtx, w, scriptedRng([]), 'm', 'a')).toBe(
      'Mox has no Effort left today',
    );
    // A Frail patient at full health can still be cured; the healing is capped.
    w.effort = { m: 1 };
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: o.maxHp } : o));
    w.frail = [{ id: 'a', tried: true }];
    expect(castHealInjury(tinyCtx, w, scriptedRng([3]), 'm', 'a')).toBeNull();
    expect(w.log.at(-1)).toBe('Mox heals a for 3, and their Frailty with it.');
    expect(nth(w.crew, 1).hp).toBe(nth(w.crew, 1).maxHp);
    w.effort = { m: 1 };
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: 1 } : o));
    expect(castHealInjury(tinyCtx, w, scriptedRng([2]), 'm', 'a')).toBeNull();
    expect(w.log.at(-1)).toBe('Mox heals a for 2.');
  });
});

describe('magic through a fight', () => {
  it('starts from the day’s Effort and Strain and keeps what the day spent', () => {
    const w = fresh();
    w.effort = { m: 1 };
    w.strain = { m: 2 };
    w.spellUses = { 'm:haste': 1, 'a:combat-precognition': 2 };
    expect(usesOf(w, 'a')).toEqual({ 'combat-precognition': 2 });
    w.frail = [{ id: 'a', tried: false }];
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    const mox = byId(b, 'm');
    const a = byId(b, 'a');
    expect(mox.mage).toMatchObject({ dayEffort: 1, effort: 1 });
    expect(mox.strain).toEqual({ taken: 0, room: 8 });
    expect(mox.dayUses).toEqual({ haste: 1 });
    const kit = mox.mage as MageKit;
    kit.effort = 0;
    kit.dayCommitted = 1;
    mox.strain = { taken: 3, room: 5 };
    mox.dayUses = { haste: 2 };
    // Heal Injury lifted a's Frailty; Mox overcast into a minute's sleep.
    a.frail = false;
    mox.status = 'down';
    mox.spell.outUntil = 9;
    mox.hp = 5;
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w).toMatchObject({ effort: { m: 0 }, strain: { m: 5 }, frail: [] });
    expect(w.spellUses).toMatchObject({ 'm:haste': 2 });
    expect(m(w).hp).toBe(5);
  });

  it('gives back Effort committed only for the fight', () => {
    const w = fresh();
    w.frail = [{ id: 'a', tried: false }];
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    const mox = byId(b, 'm');
    (mox.mage as MageKit).effort = 0;
    mox.strain = { taken: 1, room: 9 };
    // Stabilized, Mox is Frail beside a, who still is.
    mox.status = 'stable';
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w).toMatchObject({ effort: { m: 1 }, strain: { m: 1 } });
    expect(w.frail.map((f) => f.id)).toEqual(['a', 'm']);
  });
});
