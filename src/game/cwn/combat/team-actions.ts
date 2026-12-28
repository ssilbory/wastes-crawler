// The crew's team moves in a fight on foot (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.4.4
// Swarm Attack, Screen an Ally, and Hold An Action; Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Gang up, Shield a friend, Hold a shot, and Mark): who can make one, and making it.
import { step, nearer } from '../../../rules/cwn/bands.ts';
import { GANG_MOST } from '../../../rules/cwn/team.ts';
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, isUp } from './attack.ts';
import type { AttackOptions } from './attack-numbers.ts';
import { holdProblem } from './holds.ts';
import { leaveMelee } from './moves.ts';
import { attackOdds, type AttackOdds } from './odds.ts';
import { hasRoom, leaveSpot, spotOf } from './spots.ts';
import { combatSkill, gangOn, setTeam, staysWith, tidyTeam } from './team.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

export type TeamAction =
  /** Joins a gang on a foe, with the weapon they'd attack it with. */
  | { kind: 'gang-up'; actor: string; weapon: number; target: string }
  /** Makes the attack for the gang they are in. */
  | { kind: 'gang-attack'; actor: string; burst?: boolean }
  | { kind: 'shield'; actor: string; target: string }
  /** Holds an attack for when a foe acts, or with null for when any comes closer (holds.ts). */
  | { kind: 'hold'; actor: string; weapon: number; target: string | null }
  | { kind: 'mark'; actor: string; target: string };

const KINDS = ['gang-up', 'gang-attack', 'shield', 'hold', 'mark'];
export const isTeamAction = (a: { kind: string }): a is TeamAction => KINDS.includes(a.kind);

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);
const MAIN = 'the Main action is spent';
const MOVE = 'the Move action is spent';

/** The rest of the gang someone is in, by id. */
const others = (b: Battle, c: Combatant, on: string): string[] =>
  gangOn(b, on).flatMap((x) => (x === c ? [] : [x.id]));

function gangProblem(b: Battle, c: Combatant, w: CombatWeapon | undefined, t: Combatant) {
  if (c.mainUsed) return MAIN;
  if (c.team?.gang?.on === t.id) return 'already in the gang on them';
  if (!w) return 'no such weapon';
  const sighted = aim(b, c, w, t);
  if (!sighted.ok) return sighted.reason;
  return gangOn(b, t.id).length >= GANG_MOST ? 'the gang on them is full' : null;
}

function shieldProblem(b: Battle, c: Combatant, t: Combatant | undefined): string | null {
  if (!t || t === c || t.side !== c.side || !isUp(t)) return 'no friend to shield';
  if (combatSkill(c) < 1) return 'it takes a combat skill of 1';
  if (c.moveUsed) return MOVE;
  if (c.team?.shield?.ward === t.id) return 'already shielding them';
  if (c.band === t.band) return staysWith(c, t) ? null : 'pinned down behind other cover';
  if (c.fixed || c.spell.snared) return 'held fast';
  if (c.pinned) return 'pinned down';
  return step(c.band, nearer(t.band, c.band)) === t.band ? null : 'too far away';
}

/** Why a team move can't be made now, or null. */
export function teamWhyNot(b: Battle, c: Combatant, a: TeamAction): string | null {
  if (!b.ground) return 'only in a fight on foot';
  if (c.kind !== 'operator') return 'only operators do that';
  if (a.kind === 'gang-attack') {
    const { gang } = c.team ?? {};
    if (!gang) return 'not in a gang';
    const w = c.weapons[gang.weapon] as CombatWeapon;
    const sighted = aim(b, c, w, find(b, gang.on) as Combatant);
    if (!sighted.ok) return sighted.reason;
    return a.burst && (!w.burst || (w.loaded as number) < 3) ? 'can’t fire a burst' : null;
  }
  if (a.kind === 'shield') return shieldProblem(b, c, find(b, a.target));
  const t = a.target === null ? null : find(b, a.target);
  if (t === undefined || (t && (t.side === c.side || !isUp(t)))) return 'no such target';
  if (a.kind === 'hold') {
    if (c.mainUsed) return MAIN;
    if (c.moveUsed) return MOVE;
    const w = c.weapons[a.weapon];
    return w ? holdProblem(b, c, w, t) : 'no such weapon';
  }
  const foe = t as Combatant;
  if (a.kind === 'gang-up') return gangProblem(b, c, c.weapons[a.weapon], foe);
  if (c.moveUsed) return MOVE;
  if (c.blinded) return 'blinded';
  return foe.markedBy === undefined ? null : 'already marked';
}

/** Ends whatever no longer holds, as anyone falls, runs, moves, or changes sides. */
export const tidy = (b: Battle): void =>
  tidyTeam(b, (c, w, t) => {
    const weapon = c.weapons[w];
    return weapon !== undefined && aim(b, c, weapon, t).ok;
  });

function standBy(b: Battle, rng: Rng, c: Combatant, t: Combatant): void {
  c.moveUsed = true;
  if (c.band === 'melee' && t.band !== 'melee') leaveMelee(b, rng, c);
  if (!isUp(c)) return;
  // Pinned down, they shield from right where they are.
  if (!c.pinned) {
    const spot = spotOf(b, t);
    const shares = spot && (c.spot === spot.id || hasRoom(b, spot));
    leaveSpot(c);
    c.band = t.band;
    if (shares) c.spot = spot.id;
  }
  setTeam(c, { shield: { ward: t.id, met: {} } });
  b.log.push(`${c.name} shields ${t.name}.`);
}

const listed = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Makes the gang's attack, which spends nothing more, and breaks it up. */
function gangAttack(b: Battle, rng: Rng, c: Combatant, burst: boolean): void {
  const { on, weapon } = c.team?.gang as { on: string; weapon: number };
  const gang = others(b, c, on);
  for (const x of gangOn(b, on)) setTeam(x, { gang: undefined });
  const options = { burst, gang };
  attack(b, rng, c, c.weapons[weapon] as CombatWeapon, find(b, on) as Combatant, options);
}

/** Makes the move. The caller has checked teamWhyNot. */
export function teamAct(b: Battle, rng: Rng, c: Combatant, a: TeamAction): void {
  if (a.kind === 'gang-attack') return gangAttack(b, rng, c, a.burst === true);
  const t = a.target === null ? null : (find(b, a.target) as Combatant);
  if (a.kind === 'hold') {
    c.moveUsed = true;
    c.mainUsed = true;
    setTeam(c, { hold: { weapon: a.weapon, until: a.target }, gang: undefined });
    const w = c.weapons[a.weapon] as CombatWeapon;
    const near = w.melee ? 'comes within reach' : 'comes closer';
    const does = t && (!w.melee || aim(b, c, w, t).ok) ? 'acts' : near;
    b.log.push(`${c.name} holds ${w.name} until ${t?.name ?? 'a foe'} ${does}.`);
    return;
  }
  const foe = t as Combatant;
  if (a.kind === 'shield') return standBy(b, rng, c, foe);
  if (a.kind === 'mark') {
    c.moveUsed = true;
    foe.markedBy = c.id;
    b.log.push(`${c.name} marks ${foe.name}.`);
    return;
  }
  c.mainUsed = true;
  setTeam(c, { gang: { on: foe.id, weapon: a.weapon } });
  const names = gangOn(b, foe.id).map((x) => x.name);
  b.log.push(`${listed(names)} ${names.length > 1 ? 'gang' : 'gangs'} up on ${foe.name}.`);
}

/** The attack someone would make for the gang they are in, as it stands, or null. */
export function gangOdds(b: Battle, c: Combatant, options: AttackOptions = {}): AttackOdds | null {
  const { gang } = c.team ?? {};
  const w = gang && c.weapons[gang.weapon];
  const t = gang && find(b, gang.on);
  return w && t ? attackOdds(b, c, w, t, { ...options, gang: others(b, c, gang.on) }) : null;
}

/** Whoever would make a gang's attack best: the likeliest to hit, then the hardest-hitting. */
export function bestOf(b: Battle, foe: string): Combatant | undefined {
  const scored = gangOn(b, foe).map((c) => ({ c, odds: gangOdds(b, c) }));
  const rank = (o: AttackOdds | null) => (o ? o.hit * 1000 + o.damage.max : -1);
  return scored.sort((x, y) => rank(y.odds) - rank(x.odds))[0]?.c;
}

/**
 * The crew's turn is over: a gang no one has struck for strikes by itself, with a burst only on
 * auto-resolve, which always fires one if it can.
 */
export function gangsStrike(
  b: Battle,
  rng: Rng,
  settle: (b: Battle, rng: Rng) => void,
  auto = false,
): void {
  for (;;) {
    tidy(b);
    const on = b.combatants.find((c) => c.team?.gang)?.team?.gang?.on;
    if (on === undefined || b.winner) return;
    const c = bestOf(b, on) as Combatant;
    const burst =
      auto && teamWhyNot(b, c, { kind: 'gang-attack', actor: c.id, burst: true }) === null;
    gangAttack(b, rng, c, burst);
    settle(b, rng);
  }
}
