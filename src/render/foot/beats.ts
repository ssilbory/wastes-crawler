// The foes' turn told one attack at a time (Sam's call, 2026-12-26): each blow the battle recorded
// (src/game/cwn/combat/events.ts) as who did what to whom, and what everyone looked like then.
// Pure, and only ever shown: the turn has already been played.
import type { Place } from '../../game/cwn/combat/events.ts';
import type { Battle, BattleEvent, Combatant, Side } from '../../game/cwn/combat/types.ts';
import { statusText } from '../cwn-field.ts';
import { listed } from './odds-text.ts';

/** What the scene shows of someone, which a replay holds back until its moment. */
export type Shown = Pick<
  Combatant,
  'side' | 'hp' | 'status' | 'band' | 'cover' | 'totalDefense'
> & {
  spot: string | undefined;
  team?: Combatant['team'] | undefined;
  markedBy?: string | undefined;
  pinned?: Combatant['pinned'] | undefined;
};
/** Everyone as they were before a turn, by id. */
export type Before = ReadonlyMap<string, Shown>;

const shownOf = (c: Combatant): Shown => {
  const { side, hp, status, band, cover, spot, totalDefense, team, markedBy, pinned } = c;
  return { side, hp, status, band, cover, spot, totalDefense, team, markedBy, pinned };
};

export const snapshot = (b: Battle): Before => new Map(b.combatants.map((c) => [c.id, shownOf(c)]));

/** What an attack did to one of those it was on. */
export interface Hit {
  target: string;
  kind: BattleEvent['kind'];
  /** The number over them: "-9", or "miss". */
  float: string;
  /** Hit points they have left after it. */
  hp: number;
}

/** One attack, on one target or, for covering fire, on everyone it caught. */
export interface Beat extends Hit {
  actor: string;
  /** Whose attack it is. */
  side: Side;
  how: 'shot' | 'blow';
  /** One line telling it. */
  text: string;
  /** The rest of those covering fire caught, after the first. */
  others: readonly Hit[];
  /** Where everyone was then, if the battle kept it. */
  where: BattleEvent['where'];
  /** What the foes meant to do then, likewise. */
  plans: BattleEvent['plans'];
}

/** Everyone a beat's attack was on, and what it did to each. */
export const hitsOf = (x: Beat): readonly Hit[] => [x, ...x.others];
const hitOn = (x: Beat, id: string) => hitsOf(x).find((h) => h.target === id);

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
  if (e.pin !== undefined)
    return e.pin ? `${by} pins ${at} down.` : `${by} fires a burst over ${at}, who keeps moving.`;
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

/** Covering fire, name by name for a few: "Kane rakes close range: Mara for 5. Rook gets down." */
function tellRake(all: readonly BattleEvent[], by: string, name: (id: string) => string): string {
  const names = (of: (e: BattleEvent) => boolean) => all.filter(of).map((e) => name(e.target));
  const hits = all.filter((e) => e.kind === 'hit');
  if (all.length > 3)
    return `${by} rakes ${all[0]?.rake?.band} range and hits ${hits.length} of ${all.length}.`;
  const hurt = hits.map((e) => `${name(e.target)} for ${e.amount}`);
  const [safe, down] = [names((e) => e.kind === 'turned'), names((e) => e.kind === 'miss')];
  return [
    `${by} rakes ${all[0]?.rake?.band} range${hurt.length > 0 ? `: ${hurt.join(', ')}` : ''}.`,
    ...(safe.length > 0 ? [`No harm to ${listed(safe)}.`] : []),
    ...(down.length > 0 ? [`${listed(down)} ${down.length > 1 ? 'get' : 'gets'} down.`] : []),
  ].join(' ');
}

const floatOf = (e: BattleEvent): string => (e.pin ? 'pinned' : FLOAT[e.kind](e.amount));

/** The blows of one rake together, and every other by itself. */
function attacksIn(events: readonly BattleEvent[]): BattleEvent[][] {
  const out: BattleEvent[][] = [];
  for (const e of events) {
    const last = out.at(-1);
    if (e.rake && last?.[0]?.rake?.no === e.rake.no) last.push(e);
    else out.push([e]);
  }
  return out;
}

/** Every attack since `from`, in order. */
export function beatsOf(b: Battle, from: number, before: Before): Beat[] {
  const known = new Set(b.combatants.map((c) => c.id));
  const events = (b.events ?? [])
    .slice(from)
    .filter((e) => known.has(e.actor) && known.has(e.target));
  const who = (id: string) => b.combatants.find((c) => c.id === id) as Combatant;
  const nameOf = (id: string) => who(id).name;
  const left = new Map([...before].map(([id, s]) => [id, s.hp]));
  const last = (e: BattleEvent) =>
    !events.slice(events.indexOf(e) + 1).some((x) => x.target === e.target);
  const hitOf = (e: BattleEvent): Hit => {
    const t = who(e.target);
    const hurt = e.kind === 'hit' || e.kind === 'shock';
    const hp = last(e) ? t.hp : (left.get(t.id) ?? t.maxHp) - (hurt ? e.amount : 0);
    left.set(t.id, hp);
    return { target: t.id, kind: e.kind, float: floatOf(e), hp: Math.max(0, hp) };
  };
  return attacksIn(events).map((all) => {
    const e = all[0] as BattleEvent;
    const [a, t] = [who(e.actor), who(e.target)];
    const how = e.rake || e.pin !== undefined ? 'shot' : howOf(e, a, t);
    const [first, ...others] = all.map(hitOf) as [Hit, ...Hit[]];
    const fell = all
      .filter(last)
      .map((x) => who(x.target))
      .filter((x) => x.status !== 'up' && (before.get(x.id)?.status ?? 'up') === 'up');
    const told = e.rake
      ? tellRake(all, a.name, nameOf)
      : `${lead(e, a.name, t.name, nameOf)}${tell(e, how, a.name, t.name)}`;
    return {
      ...first,
      actor: a.id,
      side: e.where?.[a.id]?.side ?? a.side,
      how,
      text: `${told}${fell.map((x) => ` ${x.name} is ${statusText(x)}.`).join('')}`,
      others,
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
    const hits = told.flatMap((x) => hitOn(x, c.id) ?? []);
    const done = hits.length > 0 && !beats.slice(at + 1).some((x) => hitOn(x, c.id));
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
  hp: beats.some((x) => hitOn(x, c.id)) ? c.maxHp : c.hp,
});

const placeOf = (there: Place | undefined, was: Shown) => {
  const { band, spot, team, markedBy, pinned } = there ?? was;
  return { band, cover: was.cover, spot, team, markedBy, pinned };
};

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
