import { expect, it } from 'vitest';
import { roundPasses } from '../../../src/game/combat/conditions.ts';
import { spellStrainLabel, targetStrainLabel } from '../../../src/game/combat/magic-commands.ts';
import { overcastFallout } from '../../../src/game/combat/overcasting.ts';
import { currentActor } from '../../../src/game/combat/round.ts';
import { combatMagic } from '../../../src/game/combat/spells.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { standardBattle, who } from './helpers.ts';

it('keeps prior injuries and absences when applying overcast fallout', () => {
  const b = standardBattle([['skilled-veteran']]);
  const mage = who(b, 'Fizzwick');
  mage.skills = {};
  mage.modifiers.con = 0;
  mage.strain = null;
  b.rng = scriptedRng([]);
  overcastFallout(b, mage, 1);
  mage.strain = { max: 10, strain: 0, broken: false };
  for (const status of ['dying', 'dead', 'stable'] as const) {
    mage.status = status;
    b.rng = scriptedRng([5]);
    overcastFallout(b, mage, 1);
    expect(mage.status).toBe(status);
    expect(mage.strain.strain).toBe(0);
  }
  mage.status = 'out';
  b.rng = scriptedRng([5]);
  overcastFallout(b, mage, 1);
  expect(mage.overcastWakeRound).toBeUndefined();
  expect(mage.strain.strain).toBe(4);
  mage.status = 'dead';
  mage.overcastWakeRound = b.round;
  roundPasses(b);
  expect(mage.status).toBe('dead');
});

it('serves overlapping stun and overcast penalties on the same turn', () => {
  const b = standardBattle([['skilled-veteran']]);
  const mage = who(b, 'Fizzwick');
  mage.stunned = true;
  mage.overcastLoseMain = true;
  b.queue = [mage.id];
  expect(currentActor(b)).toBeNull();
  expect(mage.stunned).toBe(false);
  expect(mage.overcastLoseMain).toBeUndefined();
});

it('shows who pays for strain-bearing spells and healing', () => {
  const b = standardBattle([['skilled-veteran']]);
  const mage = who(b, 'Fizzwick');
  const patient = who(b, 'Grukk');
  const lookup = (id: string) => {
    const m = combatMagic(b, id);
    if (!m) throw new Error(id);
    return m;
  };
  expect(spellStrainLabel(lookup('velocitous-imbuement'))).toContain('per affected ally');
  expect(spellStrainLabel(lookup('resounding-temporal-echo'))).toContain('per extra attack');
  const vitality = lookup('augment-mortal-vitality');
  expect(targetStrainLabel(b, mage, vitality, patient)).toContain('to Grukk');
  b.hardcore = { ...b.hardcore, healerStrain: true };
  const heal = lookup('healing-touch');
  expect(targetStrainLabel(b, mage, heal, patient)).toContain('to caster');
  patient.strain = null;
  expect(targetStrainLabel(b, mage, vitality, patient)).toBe('');
  expect(targetStrainLabel(b, patient, heal, patient)).toBe('');
});
