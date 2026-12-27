// The foes' turn told one attack at a time (Sam's call, 2026-12-26): each blow the battle recorded
// (src/game/cwn/combat/events.ts) as who did what to whom, and what everyone looked like then.
// Pure, and only ever shown: the turn has already been played.
import type { Place } from '../../game/cwn/combat/events.ts';
import type { Battle, BattleEvent, Combatant, Side } from '../../game/cwn/combat/types.ts';
import { statusText } from '../cwn-field.ts';
import { listed } from './foot-team.ts';

/** What the scene shows of someone, which a replay holds back until its moment. */
export type Shown = Pick<
  Combatant,
  'side' | 'hp' | 'status' | 'band' | 'cover' | 'totalDefense'
> & {
  spot: string | undefined;
  team?: Combatant['team'] | undefined;
  markedBy?: string | undefined;
};
/** Everyone as they were before a turn, by id. */
export type Before = ReadonlyMap<string, Shown>;

const shownOf = (c: Combatant): Shown => {
  const { side, hp, status, band, cover, spot, totalDefense, team, markedBy } = c;
  return { side, hp, status, band, cover, spot, totalDefense, team, markedBy };
};

export const snapshot = (b: Battle): Before => new Map(b.combatants.map((c) => [c.id, shownOf(c)]));

export interface Beat {
  actor: string;
  target: string;
  /** Whose attack it is. */
  side: Side;
  how: 'shot' | 'blow';
  kind: BattleEvent['kind'];
  /** The number over the target: "-9", or "miss". */
  float: string;
  /** One line telling it. */
  text: string;
  /** Hit points the target has left after it. */
  hp: number;
  /** Where everyone was then, if the battle kept it. */
  where: BattleEvent['where'];
  /** What the foes meant to do then, likewise. */
  plans: BattleEvent['plans'];
}

const FLOAT: Record<BattleEvent['kind'], (n: number) => string> = {
  hit: (n) => `-${n}`,
  shock: (n) => `-${n}`,
  miss: () => 'miss',
  turned: () => 'no harm',
};

/** What a team move had to do with it, told before the attack. */
function lead(e: BattleEvent, by: string, at: string, name: (id: string) => string): string {
  if (e.held) return `${by} was waiting for this. `;
  if (e.ward !== undefined) return `${at} steps in front of ${name(e.ward)}. `;
  return e.gang ? `${listed([by, ...e.gang.map(name)])} gang up. ` : '';
}

function tell(e: BattleEvent, how: Beat['how'], by: string, at: string): string {
  const shot = how === 'shot';
  switch (e.kind) {
    case 'hit':
      return `${by} ${shot ? 'shoots' : 'hits'} ${at} for ${e.amount}.`;
    case 'shock':
      return `${by} misses ${at}, but Shock still does ${e.amount}.`;
    case 'turned':
      return `${by} ${shot ? 'shoots' : 'hits'} ${at} and does no harm.`;
    case 'miss':
      return `${by} ${shot ? 'shoots at' : 'swings at'} ${at} and misses.`;
  }
}

/** In melee they trade blows, unless all they have is a gun. */
const howOf = (e: BattleEvent, a: Combatant, t: Combatant): Beat['how'] =>
  e.kind === 'shock' || (a.band === 'melee' && t.band === 'melee' && a.weapons.some((w) => w.melee))
    ? 'blow'
    : 'shot';

/** Every attack since `from`, in order. */
export function beatsOf(b: Battle, from: number, before: Before): Beat[] {
  const known = new Set(b.combatants.map((c) => c.id));
  const events = (b.events ?? [])
    .slice(from)
    .filter((e) => known.has(e.actor) && known.has(e.target));
  const who = (id: string) => b.combatants.find((c) => c.id === id) as Combatant;
  const left = new Map([...before].map(([id, s]) => [id, s.hp]));
  return events.map((e, i) => {
    const [a, t] = [who(e.actor), who(e.target)];
    const how = howOf(e, a, t);
    const hurt = e.kind === 'hit' || e.kind === 'shock';
    const last = !events.slice(i + 1).some((x) => x.target === e.target);
    const hp = last ? t.hp : (left.get(t.id) ?? t.maxHp) - (hurt ? e.amount : 0);
    left.set(t.id, hp);
    const fell = last && t.status !== 'up' && (before.get(t.id)?.status ?? 'up') === 'up';
    return {
      actor: a.id,
      target: t.id,
      side: e.where?.[a.id]?.side ?? a.side,
      how,
      kind: e.kind,
      float: FLOAT[e.kind](e.amount),
      text: `${lead(e, a.name, t.name, (id) => who(id).name)}${tell(e, how, a.name, t.name)}${fell ? ` ${t.name} is ${statusText(t)}.` : ''}`,
      hp: Math.max(0, hp),
      where: e.where,
      plans: e.plans,
    };
  });
}

/**
 * Everyone as they look at one beat of a replay: where they were as it landed, or, where the battle
 * kept no such record, moved once they have attacked; hurt as each blow lands, and down with the last
 * one. Whoever joined since `before` is there from the first blow that found them in the fight.
 */
export function shownAt(
  b: Battle,
  beats: readonly Beat[],
  at: number,
  before: Before,
): Map<string, Shown> {
  const told = beats.slice(0, at + 1);
  const where = told.at(-1)?.where;
  const out = new Map<string, Shown>();
  for (const c of b.combatants) {
    const now = shownOf(c);
    const there = where?.[c.id];
    const was = before.get(c.id) ?? (there && fresh(c, beats));
    if (!was) continue;
    const acted = told.some((x) => x.actor === c.id);
    const hits = told.filter((x) => x.target === c.id);
    const done = hits.length > 0 && !beats.slice(at + 1).some((x) => x.target === c.id);
    out.set(c.id, {
      side: there?.side ?? was.side,
      hp: hits.at(-1)?.hp ?? was.hp,
      status: done ? now.status : was.status,
      ...placeOf(there, acted ? now : was),
      totalDefense: was.totalDefense,
    });
  }
  return out;
}

/** Someone as they came into the fight: whole, if any blow told hurts them. */
const fresh = (c: Combatant, beats: readonly Beat[]): Shown => ({
  ...shownOf(c),
  ...{ status: 'up', totalDefense: false },
  hp: beats.some((x) => x.target === c.id) ? c.maxHp : c.hp,
});

const placeOf = (there: Place | undefined, { band, cover, spot, team, markedBy }: Shown) =>
  there
    ? { band: there.band, cover, spot: there.spot, team: there.team, markedBy: there.markedBy }
    : { band, cover, spot, team, markedBy };

/** Where one side's attacks stand at a beat: whose they are, and "2 of 5". */
export function placeIn(beats: readonly Beat[], at: number): { side: Side; n: number; of: number } {
  const { side } = beats[at] as Beat;
  const mine = beats.filter((x) => x.side === side);
  return { side, n: beats.slice(0, at + 1).filter((x) => x.side === side).length, of: mine.length };
}

/** Everyone on the side now attacking who attacks at all, in order, and how far along each is. */
export function attackers(
  beats: readonly Beat[],
  at: number,
): { id: string; state: 'Done' | 'Acting' | 'Waiting' }[] {
  const { side, actor } = beats[at] as Beat;
  const ids = [...new Set(beats.filter((x) => x.side === side).map((x) => x.actor))];
  return ids.map((id) => {
    if (id === actor) return { id, state: 'Acting' };
    return { id, state: beats.slice(at).some((x) => x.actor === id) ? 'Waiting' : 'Done' };
  });
}
