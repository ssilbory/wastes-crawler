// Spells on combatants over a fight (vendor/cwn-srd/ 6.1.3.5: Bless, Curse, Slow, Haste, Combat
// Precognition, Compulsion) and overcasting's after-effects (6.1.3.3), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes mages). System Strain as 2.5.2.
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, hurt, isUp } from './attack.ts';
import { flee, staysPut } from './harm.ts';
import type { Battle, Combatant } from './types.ts';
import { magicSave } from './arts.ts';

/** A side's turn begins: overcasting's lost actions, and Haste's extra action spent. */
export function startSpellTurn(c: Combatant): void {
  c.spell.hasteAction = false;
  if (c.reflexes) c.reflexes.action = false;
  if (c.spell.skipTurn) {
    c.mainUsed = true;
    c.moveUsed = true;
    c.spell.skipTurn = false;
  }
  if (c.spell.loseMain) {
    c.mainUsed = true;
    c.spell.loseMain = false;
  }
}

/** The round is over: spells run out, and those overcasting knocked out wake. */
export function endSpellRound(b: Battle): void {
  for (const c of b.combatants) {
    const s = c.spell;
    if (s.bless !== null && s.bless < b.round) s.bless = null;
    if (s.curse && s.curse.until < b.round) s.curse = null;
    if (s.slow && s.slow.until < b.round) s.slow = null;
    if (s.haste && s.haste.until < b.round) s.haste = null;
    if (s.outUntil !== null && s.outUntil < b.round) {
      s.outUntil = null;
      if (c.status === 'down') {
        c.status = 'up';
        b.log.push(`${c.name} comes to.`);
      }
    }
  }
}

/** At the end of each round the Cursed and the Slowed make a Mental save to throw it off. */
export function roundSaves(b: Battle, rng: Rng): void {
  for (const c of b.combatants.filter(isUp)) {
    if (c.spell.curse && magicSave(rng, c, c.mentalSave)) {
      c.spell.curse = null;
      b.log.push(`${c.name} throws off the Curse.`);
    }
    if (c.spell.slow && magicSave(rng, c, c.mentalSave)) {
      c.spell.slow = null;
      b.log.push(`${c.name} shakes off the Slow.`);
    }
  }
}

/**
 * Slow, as a played combatant meets it: the psychic damage (a Mental save halves it) while it
 * can't knock them out, else the Main action lost.
 */
function slowed(b: Battle, rng: Rng, c: Combatant): void {
  const slow = c.spell.slow;
  if (!slow || c.mainUsed) return;
  if (c.hp <= slow.dice * 6) {
    c.mainUsed = true;
    b.log.push(`${c.name} struggles against the Slow and loses their action.`);
    return;
  }
  const rolled = roll(rng, { count: slow.dice, sides: 6, modifier: 0 }).total;
  const damage = magicSave(rng, c, c.mentalSave) ? Math.floor(rolled / 2) : rolled;
  b.log.push(`${c.name} pushes through the Slow for ${damage} damage.`);
  hurt(b, rng, c, damage, true);
}

/**
 * Compulsion: its next turn goes to the command, to attack one of its own side or to flee; true
 * if that took the turn.
 */
function compelled(b: Battle, rng: Rng, c: Combatant): boolean {
  const order = c.spell.compelled;
  if (!order) return false;
  c.spell.compelled = null;
  c.mainUsed = true;
  c.moveUsed = true;
  if (order === 'flee') {
    b.log.push(
      flee(c)
        ? `${c.name} turns and runs.`
        : staysPut(c, `${c.name} won’t run, but loses the turn fighting it.`),
    );
    return true;
  }
  for (const ally of b.combatants.filter((x) => x !== c && x.side === c.side && isUp(x))) {
    const w = c.weapons.find((x) => aim(b, c, x, ally).ok);
    if (w) {
      b.log.push(`${c.name} turns on ${ally.name}.`);
      for (let i = 0; i < c.attacksPerAction && isUp(ally); i++) attack(b, rng, c, w, ally);
      return true;
    }
  }
  b.log.push(`${c.name} stands confused, finding no one to turn on.`);
  return true;
}

/** Spells that shape a played combatant's turn: true if Compulsion took the whole turn. */
export function spellTurn(b: Battle, rng: Rng, c: Combatant): boolean {
  if (compelled(b, rng, c)) return true;
  // Slow's damage never knocks out: it is taken only while the hit points can bear it.
  slowed(b, rng, c);
  return false;
}
