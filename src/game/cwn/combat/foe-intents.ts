// What a foe on foot chooses to do on its turn, without a die rolled (Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: Foe roles, Foe plans, Range bands, and Foe magic), and
// whether it still can.
import { BANDS, type Band } from '../../../rules/cwn/bands.ts';
import { whyNot } from './actions.ts';
import { aim, engaged, foesOf, isUp } from './attack.ts';
import { closesForMelee } from './engage.ts';
import { fireWhyNot, type Fire } from './fire-actions.ts';
import { fireFor } from './fire-choice.ts';
import { buffed, magicOf, type FoeMagic } from './foe-magic.ts';
import { roleOf } from './roles.ts';
import { betterSpot } from './spots.ts';
import { bestAttack, bestPrey } from './targeting.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

export type Intent =
  | { kind: 'shoot'; target: string; weapon: number }
  | { kind: 'rush'; target: string }
  | { kind: 'magic'; target: string; does: FoeMagic }
  | Fire
  | { kind: 'reload'; weapon: number }
  | { kind: 'move' }
  | { kind: 'cover' };
/** One that is meant for someone. */
type Fight = Extract<Intent, { target: string }>;

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

const held = (c: Combatant) => c.fixed || c.spell.snared || c.pinned !== undefined;
/** Moves left: the Move action, and the Main as a second move (2.4.3). */
const moves = (c: Combatant) => (held(c) ? 0 : Number(!c.moveUsed) + Number(!c.mainUsed));

/** What a gun in hand needs first: nothing, a quick reload, a step in to close, or one back to it. */
export type Footing = 'here' | 'reload' | 'in' | 'back';

/** How a foe could shoot someone this turn, if it can. */
export function footing(b: Battle, c: Combatant, w: CombatWeapon, t: Combatant): Footing | null {
  if (c.mainUsed) return null;
  if (aim(b, c, w, t).ok) return 'here';
  if (c.moveUsed) return null;
  if (w.loaded === 0)
    return w.quickReload && aim(b, c, { ...w, loaded: w.magazine }, t).ok ? 'reload' : null;
  if (held(c) || !aim(b, { ...c, band: 'close' }, w, t).ok) return null;
  if (c.band === 'far') return 'in';
  // Held in melee with no way to fight there.
  return engaged(b, c) && !bestAttack(b, c) ? 'back' : null;
}

/** Whether one of the crew is in the melee band, so that no one else can be pulled into it. */
const met = (b: Battle, c: Combatant) => foesOf(b, c).some((f) => isUp(f) && f.band === 'melee');

/** Why a foe can't close with someone this turn and strike them, or get as far as it can. */
function rushProblem(b: Battle, c: Combatant, t: Combatant): string | null {
  const reach = (w: CombatWeapon) =>
    w.melee && aim(b, { ...c, band: 'melee' }, w, { ...t, band: 'melee' }).ok;
  if (!c.weapons.some(reach)) return `it can’t hurt ${t.name}`;
  if (t.band !== 'melee') {
    if (t.band !== 'close') return `${t.name} is out of reach`;
    if (met(b, c) || !closesForMelee(c)) return `the way to ${t.name} is barred`;
  }
  const away = BANDS.indexOf(c.band);
  const cost = t.band === 'melee' ? away : Math.max(1, away);
  if (cost === 0) return c.mainUsed ? 'it has no action left' : null;
  return cost > moves(c) ? `it can’t get to ${t.name}` : null;
}

function shotProblem(b: Battle, c: Combatant, t: Combatant, w: CombatWeapon): string | null {
  if (footing(b, c, w, t)) return null;
  const sighted = aim(b, c, w, t);
  return sighted.ok ? 'it has no action left' : `no shot at ${t.name}, ${sighted.reason}`;
}

/** How far in a foe goes with no one to fight from where it is. */
export const nearest = (c: Combatant): Band => (roleOf(c).fights === 'rusher' ? 'melee' : 'close');

/** Why a foe can't do what it meant to any more, or null; worse odds alone are no reason. */
export function problem(b: Battle, c: Combatant, i: Intent): string | null {
  const why = hindrance(b, c, i);
  if (!why || !c.pinned) return why;
  const free = { ...c };
  delete free.pinned;
  return hindrance(b, free, i) === why ? why : 'it’s pinned down';
}

function hindrance(b: Battle, c: Combatant, i: Intent): string | null {
  if ('target' in i) {
    const t = find(b, i.target);
    if (t.side === c.side) return `${t.name} is on its side now`;
    if (!isUp(t)) return `${t.name} is out of the fight`;
    if (i.kind === 'rush') return rushProblem(b, c, t);
    if (i.kind === 'shoot') return shotProblem(b, c, t, c.weapons[i.weapon] as CombatWeapon);
    if (i.kind === 'pin') {
      const why = fireWhyNot(b, c, { ...i, actor: c.id });
      return why && `it can’t pin ${t.name}, ${why}`;
    }
    if (i.does.kind === 'cast' && i.does.spell === 'dispel' && !buffed(b, t))
      return `${t.name} has no spell to end`;
    return whyNot(b, i.does);
  }
  if (i.kind === 'suppress') {
    const why = fireWhyNot(b, c, { ...i, actor: c.id });
    return why && `no covering fire at ${i.band} range, ${why}`;
  }
  return reached(b, c, i) ?? idleProblem(b, c, i);
}

/** Why a foe can't reload, move, or take cover. */
function idleProblem(b: Battle, c: Combatant, i: Exclude<Intent, Fight | { kind: 'suppress' }>) {
  if (i.kind === 'reload') return whyNot(b, { kind: 'reload', actor: c.id, weapon: i.weapon });
  if (i.kind === 'move') return moves(c) > 0 ? null : 'it can’t move';
  if (c.band === 'melee') return 'it’s in melee';
  if (held(c)) return 'it can’t move';
  if (c.moveUsed) return 'it has no move left';
  return coverFor(b, c) ? null : 'there’s no cover left';
}

/**
 * What a foe with no one to fight meant to do is off once it has someone, though an empty gun is
 * still worth reloading unless it has been met in melee and can fight there.
 */
function reached(b: Battle, c: Combatant, i: Intent): string | null {
  if (i.kind === 'reload' && !(engaged(b, c) && (magicOf(b, c) ?? bestAttack(b, c)))) return null;
  const now = someone(b, c);
  return now ? `${find(b, now.target).name} has come within reach` : null;
}

/** The better cover a foe could step into in its band now, if any. */
export const coverFor = (b: Battle, c: Combatant) =>
  c.moveUsed || held(c) || c.band === 'melee' ? undefined : betterSpot(b, c, true);

/** Someone to close with and strike. */
function rush(b: Battle, c: Combatant): Fight | null {
  const prey = bestPrey(b, { ...c, band: 'melee' }, met(b, c) ? 'melee' : 'close');
  return prey && !rushProblem(b, c, prey) ? { kind: 'rush', target: prey.id } : null;
}

/** The best attack from here, then after a quick reload, then from the close band. */
function shoot(b: Battle, c: Combatant): Fight | null {
  const full = c.weapons.map((w) => (w.quickReload ? { ...w, loaded: w.magazine } : w));
  for (const from of [c, { ...c, weapons: full }, { ...c, band: 'close' as const }]) {
    const a = bestAttack(b, from);
    if (!a) continue;
    const [w, t] = [c.weapons[a.weapon] as CombatWeapon, find(b, a.target)];
    if (w.melee && !c.mainUsed) return { kind: 'rush', target: t.id };
    if (!w.melee && footing(b, c, w, t)) return { kind: 'shoot', target: t.id, weapon: a.weapon };
  }
  return null;
}

/** With no one to fight now: a reload, a step nearer, or cover. */
function ready(b: Battle, c: Combatant): Intent | null {
  const empty = c.weapons.findIndex((w) => w.loaded === 0);
  const list: Intent[] = [
    ...(empty >= 0 ? [{ kind: 'reload', weapon: empty } as const] : []),
    // A foe who only lacks the action to attack stays where it is.
    ...(BANDS.indexOf(c.band) > BANDS.indexOf(nearest(c)) && !bestAttack(b, c)
      ? [{ kind: 'move' } as const]
      : []),
    ...(roleOf(c).fights === 'shooter' ? [{ kind: 'cover' } as const] : []),
  ];
  return list.find((i) => problem(b, c, i) === null) ?? null;
}

/** Whom a foe would use magic on, rush, or shoot now, by its role. */
function someone(b: Battle, c: Combatant): Fight | null {
  const magic = magicOf(b, c);
  if (magic)
    return {
      kind: 'magic',
      target: magic.kind === 'banish' ? magic.spirit : magic.target,
      does: magic,
    };
  return (roleOf(c).fights === 'rusher' ? rush(b, c) : null) ?? shoot(b, c);
}

/** Someone to fight, or, in place of a shot, covering fire or a pin. */
function fight(b: Battle, c: Combatant): Intent | null {
  const one = someone(b, c);
  return (one?.kind === 'shoot' && fireFor(b, c, roleOf(c))) || one;
}

/** What a foe would do now with the actions it has left, or null for nothing. */
export const intentOf = (b: Battle, c: Combatant): Intent | null => fight(b, c) ?? ready(b, c);
