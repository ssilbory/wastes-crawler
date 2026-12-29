// Hacking machines in a fight (vendor/cwn-srd/ 4.2.2 Hacking Cyberware or Drones, 4.3.4 Verbs),
// with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Hacking in fights): wireless, so
// only machines in the melee or close bands; every one difficulty 8; a Hijacked machine attacks
// only when commanded, keeping on at its last target; the Warden hacks the crew's drones.
import { distance } from '../../../rules/cwn/bands.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { glitchRounds, opposedRoll } from '../../../rules/cwn/cyberspace.ts';
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, isUp } from './attack.ts';
import { goesOn } from './holds.ts';
import { freeSpot } from './spots.ts';
import type { Battle, Combatant, HackKit } from './types.ts';

/** 4.2.2: a drone with no operator jacked in is difficulty 8 (Sam's call: all of them). */
export const DRONE_DIFFICULTY = 8;
/** The Verbs that do something to a drone in a fight. */
export const DRONE_VERBS = ['glitch', 'deactivate', 'sabotage', 'hijack', 'blind', 'delude'];
const ONGOING = ['glitch', 'hijack', 'blind', 'delude'];

export type HackAction =
  | { kind: 'hack'; actor: string; verb: string; target: string; order?: string; free?: boolean }
  | { kind: 'command'; actor: string; machine: string; target: string };

const HACK_KINDS = ['hack', 'command'];
export const isHackAction = (a: { kind: string }): a is HackAction => HACK_KINDS.includes(a.kind);

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);
const other = (side: Combatant['side']) => (side === 'party' ? 'enemy' : 'party');

/** Why the hack or command can't be made now, or null. */
export function hackWhyNot(b: Battle, actor: Combatant, a: HackAction): string | null {
  const kit = actor.kit;
  if (!kit) return 'no deck, link, and Drone program to hack with';
  // 3.6.7.7: Enhanced Reflexes' bonus Main action can't go to cyberspace.
  if (actor.reflexes?.action && !(a.kind !== 'command' && a.free))
    return 'a reflexes action can’t go to cyberspace';
  if (a.kind === 'command') {
    const m = get(b, a.machine);
    if (!m || m.hijackedBy !== actor.id || !isUp(m)) return 'no machine of theirs to command';
    if (actor.mainUsed) return 'the Main action is spent';
    const t = get(b, a.target);
    return t && isUp(t) && t.side !== actor.side ? null : 'no such target';
  }
  if (a.free ? !kit.hacker || actor.freeHack : actor.mainUsed)
    return a.free ? 'no free hacking action left' : 'the Main action is spent';
  const verb = kit.verbs[a.verb];
  if (!verb || !DRONE_VERBS.includes(a.verb)) return 'load a Verb that works on a drone';
  const t = get(b, a.target);
  if (!t?.hackable || !isUp(t) || t.side === actor.side) return 'no machine to hack there';
  if (distance(actor.band, t.band) === 'far') return 'out of wireless range';
  if (a.verb === 'sabotage' && b.sabotaged.includes(t.id))
    return 'it’s been Sabotaged once already';
  const running = b.programs.filter((p) => p.hacker === actor.id).length;
  if (ONGOING.includes(a.verb) && running >= kit.cpu) return 'no free CPU';
  return (b.access[actor.id] ?? 0) < verb.access ? 'not enough Access' : null;
}

/** Fires every weapon of a held machine that can reach its target. */
function strike(b: Battle, rng: Rng, m: Combatant, target: Combatant): void {
  for (const w of m.weapons)
    if (isUp(target) && aim(b, m, w, target).ok) attack(b, rng, m, w, target);
}

/** What the program does once it runs (4.3.4). */
function apply(
  b: Battle,
  rng: Rng,
  actor: Combatant,
  kit: HackKit,
  a: Extract<HackAction, { kind: 'hack' }>,
  t: Combatant,
): void {
  const until = a.verb === 'glitch' ? b.round + glitchRounds(kit.program) : null;
  if (ONGOING.includes(a.verb))
    b.programs.push({ hacker: actor.id, verb: a.verb, target: t.id, until });
  if (a.verb === 'glitch' || a.verb === 'deactivate' || a.verb === 'sabotage') {
    freeSpot(t);
    t.status = 'disabled';
    t.glitchedUntil = until;
    if (a.verb === 'sabotage') b.sabotaged.push(t.id);
  }
  if (a.verb === 'blind') t.blinded = true;
  if (a.verb === 'delude') t.deluded = true;
  if (a.verb === 'hijack') {
    freeSpot(t);
    t.side = actor.side;
    t.hijackedBy = actor.id;
    t.order = a.order ?? null;
    // One command comes free with the Hijack (4.3.4).
    const first = a.order ? get(b, a.order) : undefined;
    if (first && isUp(first)) strike(b, rng, t, first);
  }
}

/**
 * 4.2.2: runs a Verb with the Drone Subject at a machine in range: the Main action (or the Hacker
 * Edge's free one), the Verb's Access, and an Int/Program check at difficulty 8, -2 wireless.
 */
export function hackAct(b: Battle, rng: Rng, actor: Combatant, a: HackAction): void {
  const kit = actor.kit as HackKit;
  if (a.kind === 'command') {
    actor.mainUsed = true;
    const m = get(b, a.machine) as Combatant;
    m.order = a.target;
    b.log.push(`${actor.name} sends ${m.name} at ${(get(b, a.target) as Combatant).name}.`);
    strike(b, rng, m, get(b, a.target) as Combatant);
    return;
  }
  if (a.free) actor.freeHack = true;
  else actor.mainUsed = true;
  const verb = kit.verbs[a.verb] as HackKit['verbs'][string];
  b.access = { ...b.access, [actor.id]: (b.access[actor.id] ?? 0) - verb.access };
  const t = get(b, a.target) as Combatant;
  const check = cwnSkillCheck(
    rng,
    kit.program,
    kit.int,
    DRONE_DIFFICULTY,
    verb.checkMod + kit.penalty,
  );
  if (!check.success) {
    b.log.push(`${actor.name}'s ${verb.name} Drone bounces off ${t.name}.`);
    return;
  }
  b.log.push(`${actor.name} runs ${verb.name} Drone on ${t.name}.`);
  apply(b, rng, actor, kit, a, t);
}

/** Held machines keep on at their last target each of their side's turns (4.2.6 Issue Command). */
export function heldAct(
  b: Battle,
  rng: Rng,
  side: Combatant['side'],
  start = 0,
  pause = () => false,
): number | undefined {
  for (const [offset, m] of b.combatants.slice(start).entries()) {
    if (m.side !== side || m.hijackedBy === null || !isUp(m)) continue;
    const t = m.order ? get(b, m.order) : undefined;
    if (t && isUp(t) && t.side !== m.side) {
      strike(b, rng, m, t);
      if (pause()) return start + offset + 1;
    }
  }
}

/** Ends a program: what it did wears off. */
function end(b: Battle, p: Battle['programs'][number]): void {
  const t = get(b, p.target) as Combatant;
  if (p.verb === 'glitch' && t.status === 'disabled') {
    t.status = 'up';
    t.glitchedUntil = null;
  }
  if (p.verb === 'blind') t.blinded = false;
  if (p.verb === 'delude') t.deluded = false;
  if (p.verb === 'hijack' && t.hijackedBy === p.hacker) {
    freeSpot(t);
    t.side = other(t.side);
    t.hijackedBy = null;
    t.order = null;
  }
  b.programs = b.programs.filter((x) => x !== p);
}

/** Programs end when their hacker goes down (4.3.0), and Glitch runs out after its rounds. */
export function endPrograms(b: Battle): void {
  for (const p of [...b.programs]) {
    const hacker = get(b, p.hacker) as Combatant;
    if (!isUp(hacker) || (p.until !== null && p.until < b.round)) end(b, p);
  }
}

/**
 * Sam's call (Hacking in fights): each round the Warden tries to Hijack one of the crew's drones,
 * at 7 plus a third of its pilot's level (4.2.2); a drone it holds fights the crew.
 */
export function wardenTurn(b: Battle, rng: Rng, settle: (b: Battle, rng: Rng) => void): void {
  const w = b.warden;
  if (!w) return;
  const drone = b.combatants.find((c) => c.kind === 'drone' && c.side === 'party' && isUp(c));
  if (drone) {
    const pilot = b.combatants.find((c) => c.id === drone.pilot);
    const difficulty = 7 + Math.ceil((pilot?.level ?? 0) / 3);
    if (opposedRoll(rng, w.skill + w.int) >= difficulty) {
      drone.side = 'enemy';
      drone.hijackedBy = 'warden';
      b.log.push(`The Warden seizes ${drone.name}.`);
    }
  }
  for (const m of b.combatants.filter(
    (c) => c.hijackedBy === 'warden' && c.side === 'enemy' && isUp(c),
  )) {
    const t = b.combatants.find(
      (c) => c.side === 'party' && isUp(c) && m.weapons.some((wp) => aim(b, m, wp, c).ok),
    );
    if (t && goesOn(b, rng, m, 'acts', settle)) strike(b, rng, m, t);
  }
}
