// Sam's house vehicle spells (8g; docs/rules-adaptation.md, Chrome Wastes vehicle magic): they
// target vehicles, never the people inside.
import { damageThroughArmor } from '../../../rules/cwn/vehicles.ts';
import { roll } from '../../../rules/dice.ts';
import { spellLevel } from '../../../rules/cwn/magic.ts';
import { magicSave } from './arts.ts';
import { driverOf } from './attack.ts';
import { hurt } from './harm.ts';
import type { Cast } from './spell-effects.ts';

const dice = (c: Cast, sides: number) =>
  roll(c.rng, { count: spellLevel(c.mage.level), sides, modifier: 0 }).total;

/** The driver's Mental save against a hex; a vehicle with no one at the wheel can't make one. */
function driverSaves(c: Cast): boolean {
  const driver = driverOf(c.b, c.target.id);
  return driver !== undefined && magicSave(c.rng, driver, driver.mentalSave);
}

/** Applies a vehicle spell; true if the spell was one. */
export function vehicleSpell(c: Cast): boolean {
  const t = c.target;
  const s = t.spell;
  switch (c.spell.id) {
    case 'rust-bolt': {
      const through = damageThroughArmor(dice(c, 8), t.armor);
      c.b.log.push(`Rust eats into ${t.name} for ${through}.`);
      hurt(c.b, c.rng, t, through, false);
      return true;
    }
    case 'engine-hex':
      if (driverSaves(c)) c.b.log.push(`${t.name}'s driver keeps the engine turning.`);
      else {
        s.stalledUntil = c.b.round + 1;
        c.b.log.push(`${t.name}'s engine chokes and stalls.`);
      }
      return true;
    case 'sure-wheel':
      s.driveBonus += 2;
      return true;
    case 'road-curse':
      if (driverSaves(c)) c.b.log.push(`${t.name}'s driver shakes off the Road Curse.`);
      else s.driveBonus -= 2;
      return true;
    case 'mend-machine': {
      const healed = Math.min(t.maxHp - t.hp, dice(c, 6));
      t.hp += healed;
      c.b.log.push(`${t.name} knits back together for ${healed}.`);
      return true;
    }
    case 'iron-hide':
      t.armor += 2 + Math.floor(c.mage.level / 3);
      return true;
    case 'wheelspeed':
      t.speed += 2;
      return true;
    default:
      return false;
  }
}
