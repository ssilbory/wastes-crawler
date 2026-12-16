// The flow of a Chrome Wastes fight (vendor/cwn-srd/ 2.4.1 sequence, 2.4.2 side initiative,
// 2.5.1 dying, 5.2.0 and 5.2.1 Morale), with its foes and autonomous drones played by ai.ts.
import { rollDie } from '../../../rules/dice.ts';
import { cwnBreaks, cwnMoraleRoll } from '../../../rules/cwn/core.ts';
import { CWN_MORTAL_ROUNDS } from '../../../rules/cwn/injury.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isUp } from './attack.ts';
import { flee } from './harm.ts';
import { endPrograms } from './hacking.ts';
import { endSpellRound, startSpellTurn } from './conditions.ts';
import { releaseSpirits } from './spirits.ts';
import type { Battle, Combatant, Side } from './types.ts';

/** 2.4.2: 1d8 plus the operators' best Dex modifier, even below 0; twice with Alert (1.6.1). */
function sideInitiative(rng: Rng, members: readonly Combatant[], side: Side): number {
  const ops = members.filter((m) => m.kind === 'operator');
  const best = side === 'party' && ops.length > 0 ? Math.max(...ops.map((m) => m.dexModifier)) : 0;
  const twice = members.some((m) => m.alert);
  const roll = rollDie(rng, 8);
  return (twice ? Math.max(roll, rollDie(rng, 8)) : roll) + best;
}

function rollInitiative(rng: Rng, combatants: Combatant[]): { first: Side; log: string } {
  const party = combatants.filter((c) => c.side === 'party');
  const enemy = combatants.filter((c) => c.side === 'enemy');
  const p = sideInitiative(rng, party, 'party');
  const e = sideInitiative(rng, enemy, 'enemy');
  // PC sides win ties.
  const first: Side = p >= e ? 'party' : 'enemy';
  return {
    first,
    log: `Initiative: party ${p}, foes ${e}. The ${first === 'party' ? 'party' : 'foes'} act first.`,
  };
}

export function startBattle(
  rng: Rng,
  combatants: Combatant[],
  footSide?: Side,
  surprised?: Side,
): Battle {
  // Road fights against the rig give the side on foot initiative (Sam's call, changes 2.4.2).
  const { first, log } = footSide
    ? { first: footSide, log: 'The side on foot wins initiative.' }
    : rollInitiative(rng, combatants);
  // 2.4.2.2: the side caught unaware gives the other a free round; initiative, rolled now, follows.
  const free: Side | null = surprised ? (surprised === 'party' ? 'enemy' : 'party') : null;
  const b: Battle = {
    round: 1,
    turn: free ?? first,
    first: free ?? first,
    combatants,
    log: free
      ? [
          `The ${free === 'party' ? 'party strikes' : 'foes strike'} first, a free round before initiative.`,
        ]
      : [log],
    ...(free && { surprise: { first, log } }),
    events: [],
    moraleChecked: { firstDeath: false, halfDown: false },
    winner: null,
    programs: [],
    access: {},
    warden: null,
    sabotaged: [],
  };
  beginTurn(b, b.first);
  return b;
}

const gone = (c: Combatant) => !isUp(c);

/** 5.2.1: a foe group checks Morale on its first death and when more than half are down. */
export function checkMorale(b: Battle, rng: Rng): void {
  const foes = b.combatants.filter((c) => c.side === 'enemy' && c.morale !== null);
  // Sam's call (Machines): a destroyed machine counts as a death.
  const dead = foes.some(
    (c) => c.status === 'dead' || (c.kind === 'machine' && c.status === 'destroyed'),
  );
  const half = foes.filter(gone).length * 2 > foes.length;
  const trigger = (dead && !b.moraleChecked.firstDeath) || (half && !b.moraleChecked.halfDown);
  if (dead) b.moraleChecked.firstDeath = true;
  if (half) b.moraleChecked.halfDown = true;
  if (!trigger) return;
  const roll = cwnMoraleRoll(rng);
  b.log.push(`The foes check their morale (${roll}).`);
  for (const c of foes.filter(isUp)) {
    if (cwnBreaks(roll, c.morale as number))
      b.log.push(flee(c) ? `${c.name} breaks and runs.` : `${c.name} won’t run.`);
  }
}

/**
 * A side has lost when none of its fighters (operators, or foes) can fight on. Spirits whose
 * summoner is gone fade first, so they can't hold up the end.
 */
export function checkWinner(b: Battle): void {
  releaseSpirits(b);
  const fighters = (side: Side) =>
    b.combatants.filter(
      (c) => c.side === side && (side === 'enemy' ? c.kind !== 'vehicle' : c.kind === 'operator'),
    );
  if (!fighters('enemy').some(isUp)) b.winner = 'party';
  else if (!fighters('party').some(isUp)) b.winner = 'enemy';
  if (b.winner === 'party') b.log.push('The foes are beaten.');
  // With the rig away (Driving for range), the fight ends once no one is left behind.
  else if (b.winner) b.log.push(b.escaped ? 'The crew gets away.' : 'The party falls.');
}

/**
 * A side's turn begins: actions refresh, vehicles' guns are ready, and each moving vehicle's
 * driver spends the Main action at the wheel (2.4.8). If the driver is down, the next one aboard
 * takes the wheel.
 */
export function beginTurn(b: Battle, side: Side): void {
  b.turn = side;
  for (const c of b.combatants.filter((x) => x.side === side)) {
    c.mainUsed = false;
    c.moveUsed = false;
    c.totalDefense = false;
    c.withdrawn = false;
    c.stunt = false;
    c.rangeSet = false;
    c.mountsFired = [];
    c.freeHack = false;
    startSpellTurn(c);
  }
  for (const v of b.combatants.filter((x) => x.side === side && x.kind === 'vehicle' && isUp(x))) {
    const aboard = b.combatants.filter(
      (x) => x.aboard === v.id && x.kind !== 'passenger' && isUp(x),
    );
    let driver = aboard.find((x) => x.driving);
    if (!driver && aboard[0]) {
      driver = aboard[0];
      driver.driving = true;
      b.log.push(`${driver.name} takes the wheel of ${v.name}.`);
    }
    if (driver) driver.mainUsed = true;
  }
}

/** 2.5.1: the Mortally Wounded die at the end of the sixth round after the one they fell in. */
function endRound(b: Battle): void {
  for (const c of b.combatants) {
    c.charging = false;
    c.shockIgnoredThisRound = false;
    if (c.status === 'mortal' && c.fellRound !== b.round) {
      c.mortalRounds += 1;
      if (c.mortalRounds >= CWN_MORTAL_ROUNDS) {
        c.status = 'dead';
        b.log.push(`${c.name} dies of their wounds.`);
      }
    }
  }
  b.round += 1;
  // Glitch runs out (4.3.4); so do spells, and the overcast wake (6.1.3.3, 6.1.3.5).
  endPrograms(b);
  endSpellRound(b);
}

/** Ends the acting side's turn: the other side acts, or the round ends. */
export function endTurn(b: Battle): void {
  if (b.winner) return;
  if (b.surprise) {
    const { first, log } = b.surprise;
    delete b.surprise;
    endRound(b);
    checkWinner(b);
    if (b.winner) return;
    b.first = first;
    b.log.push(log);
    beginTurn(b, first);
    return;
  }
  const other: Side = b.turn === 'party' ? 'enemy' : 'party';
  if (b.turn !== b.first) {
    endRound(b);
    checkWinner(b);
  }
  if (!b.winner) beginTurn(b, b.turn === b.first ? other : b.first);
}
