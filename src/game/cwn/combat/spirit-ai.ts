// Spirits acting on their own in a fight (vendor/cwn-srd/ 6.2.6: on their summoner's initiative;
// 6.2.8 powers), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes summoners): the
// game plays them, helping first, then hindering, then fighting.
import { rollDie } from '../../../rules/dice.ts';
import { step } from '../../../rules/cwn/bands.ts';
import { curseOrFavor } from '../../../rules/cwn/summoning.ts';
import type { Rng } from '../../../rules/rng.ts';
import { attack, foesOf, hurt, isUp } from './attack.ts';
import { bestAttack } from './targeting.ts';
import { addStrain, canStrain } from './spell-state.ts';
import { living } from './harm.ts';
import type { Action } from './actions.ts';
import type { Battle, Combatant, CombatWeapon, SpiritTraits } from './types.ts';
import { magicSave } from './arts.ts';
import { setOff } from './holds.ts';
import { betweenWaves } from './waves.ts';

/** The rest of the fight, for spirit Curses. */
const FIGHT = 9999;

const has = (s: SpiritTraits, power: string) => s.powers.includes(power);
const used = (s: SpiritTraits, power: string) => s.uses[power] ?? 0;
const spend = (s: SpiritTraits, power: string) => {
  s.uses = { ...s.uses, [power]: used(s, power) + 1 };
};
/** Curse, Favor, and Ensnare reach at most the spirit's hit dice of targets. */
const left = (s: SpiritTraits, power: string) => has(s, power) && used(s, power) < s.hitDice;

const crew = (b: Battle, c: Combatant) =>
  b.combatants.filter((x) => x.side === c.side && x.kind === 'operator' && isUp(x));
const minds = (b: Battle, c: Combatant) =>
  foesOf(b, c).filter((f) => isUp(f) && living(f) && f.aboard === null);

/** Merciful Hands: 1d8 to an ally at half health or less, 1d8 to itself, a Strain to them. */
function mercy(b: Battle, rng: Rng, c: Combatant, s: SpiritTraits): boolean {
  if (!has(s, 'merciful-hands')) return false;
  const ally = crew(b, c).find((x) => x.hp * 2 <= x.maxHp && canStrain(x, 1));
  if (!ally) return false;
  const healed = Math.min(ally.maxHp - ally.hp, rollDie(rng, 8));
  ally.hp += healed;
  addStrain(ally, 1);
  b.log.push(`${c.name} mends ${ally.name} for ${healed}.`);
  hurt(b, rng, c, rollDie(rng, 8), false);
  return true;
}

function favor(b: Battle, c: Combatant, s: SpiritTraits): boolean {
  const ally = left(s, 'favor') ? crew(b, c).find((x) => x.spell.favor === null) : undefined;
  if (!ally) return false;
  spend(s, 'favor');
  ally.spell.favor = curseOrFavor(s.level);
  b.log.push(`${c.name} favors ${ally.name}.`);
  return true;
}

function curse(b: Battle, c: Combatant, s: SpiritTraits): boolean {
  const foe = left(s, 'curse') ? minds(b, c).find((f) => f.spell.curse === null) : undefined;
  if (!foe) return false;
  spend(s, 'curse');
  foe.spell.curse = { penalty: curseOrFavor(s.level), until: FIGHT };
  b.log.push(`${c.name} curses ${foe.name}.`);
  return true;
}

/** Spirit Whispers, as Compulsion: turn on its own if it has any, else flee; once a fight each. */
function whisper(b: Battle, rng: Rng, c: Combatant, s: SpiritTraits): boolean {
  if (!has(s, 'spirit-whispers')) return false;
  const foe = minds(b, c).find((f) => !f.spell.immune.includes('spirit-whispers'));
  if (!foe) return false;
  foe.spell.immune.push('spirit-whispers');
  if (magicSave(rng, foe, foe.mentalSave)) {
    b.log.push(`${foe.name} shrugs off ${c.name}'s whispers.`);
    return true;
  }
  const friends = b.combatants.some((x) => x !== foe && x.side === foe.side && isUp(x));
  foe.spell.compelled = friends ? 'attack-ally' : 'flee';
  b.log.push(`${c.name} whispers to ${foe.name}.`);
  return true;
}

/** Ensnare: an Evasion save, or the foe can't move for the fight. */
function ensnare(b: Battle, rng: Rng, c: Combatant, s: SpiritTraits): boolean {
  const foe = left(s, 'ensnare')
    ? foesOf(b, c).find(
        (f) => isUp(f) && !f.spell.snared && f.aboard === null && f.kind !== 'vehicle',
      )
    : undefined;
  if (!foe) return false;
  spend(s, 'ensnare');
  if (magicSave(rng, foe, foe.evasionSave)) {
    b.log.push(`${foe.name} slips ${c.name}'s snare.`);
    return true;
  }
  foe.spell.snared = true;
  b.log.push(`${c.name} snares ${foe.name}.`);
  return true;
}

/** One spirit's turn: a power if one is worth using, else an attack, else closing in. */
function spiritTurn(b: Battle, rng: Rng, c: Combatant): void {
  const s = c.spirit as SpiritTraits;
  if (s.readyRound > b.round) return;
  // A machine spirit inside a vehicle lends its strength there instead (8g).
  if (c.aboard) return;
  if (setOff(b, rng, c, 'acts') && !isUp(c)) return;
  if (mercy(b, rng, c, s) || favor(b, c, s) || curse(b, c, s)) return;
  if (whisper(b, rng, c, s) || ensnare(b, rng, c, s)) return;
  // A spirit's best attack is always a plain one with its own weapons.
  const shot = bestAttack(b, c) as Extract<Action, { kind: 'attack' }> | null;
  if (shot) {
    const target = b.combatants.find((x) => x.id === shot.target) as Combatant;
    attack(b, rng, c, c.weapons[shot.weapon] as CombatWeapon, target);
    return;
  }
  if (betweenWaves(b, c)) return;
  if (c.weapons.length > 0 && c.band !== 'melee' && !c.spell.snared) {
    if (setOff(b, rng, c, 'comes closer') && !isUp(c)) return;
    c.band = step(c.band, true);
    b.log.push(`${c.name} closes to ${c.band} range.`);
    setOff(b, rng, c, 'comes within reach');
  }
}

/** Every ready spirit on the acting side takes its turn (6.2.6). */
export function spiritsAct(
  b: Battle,
  rng: Rng,
  settle: (b: Battle, rng: Rng) => void,
  start = 0,
  pause = () => false,
): number | undefined {
  for (const [offset, c] of b.combatants.slice(start).entries()) {
    if (b.winner || !c.spirit || c.side !== b.turn || !isUp(c)) continue;
    spiritTurn(b, rng, c);
    settle(b, rng);
    if (pause()) return start + offset + 1;
  }
}
