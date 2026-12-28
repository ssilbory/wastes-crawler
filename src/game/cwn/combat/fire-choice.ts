// When to lay covering fire or pin someone rather than shoot (docs/rules-adaptation.md, Chrome
// Wastes: Covering fire, Pin, and Foe plans), by simple rules and without a die rolled.
import { BANDS } from '../../../rules/cwn/bands.ts';
import { fireWhyNot, pinChance, type Fire, type FireAction } from './fire-actions.ts';
import { isUp } from './harm.ts';
import { rakeOdds } from './rake.ts';
import type { Role } from './roles.ts';
import { spotOf } from './spots.ts';
import type { Battle, Combatant } from './types.ts';
import { pinCost, threat } from './worth.ts';

type Pin = Extract<Fire, { kind: 'pin' }>;

const most = <T>(all: readonly T[], rank: (x: T) => number): T | undefined =>
  all.map((x) => ({ x, n: rank(x) })).sort((x, y) => y.n - x.n)[0]?.x;

const open = (b: Battle, c: Combatant, fire: Fire) =>
  fireWhyNot(b, c, { ...fire, actor: c.id }) === null;

/** The covering fire that would take most off the other side, of what catches at least so many. */
function bestRake(
  b: Battle,
  c: Combatant,
  least: number,
): { fire: Fire; worth: number } | undefined {
  const all = c.weapons.flatMap((w, weapon) =>
    BANDS.flatMap((band) => {
      const fire: Fire = { kind: 'suppress', weapon, band };
      if (!open(b, c, fire)) return [];
      const caught = rakeOdds(b, c, w, band).caught.flatMap((x) => {
        const t = b.combatants.find((y) => y.id === x.id) as Combatant;
        return t.kind === 'passenger' ? [] : [x.chance * Math.min(t.hp, (x.min + x.max) / 2)];
      });
      return caught.length < least ? [] : [{ fire, worth: caught.reduce((n, x) => n + x, 0) }];
    }),
  );
  return most(all, (x) => x.worth);
}

/** Everyone someone could pin now, with the gun for it. */
const pins = (b: Battle, c: Combatant): { fire: Pin; t: Combatant }[] =>
  c.weapons.flatMap((_, weapon) =>
    b.combatants.flatMap((t) => {
      const fire: Pin = { kind: 'pin', weapon, target: t.id };
      return t.kind !== 'passenger' && open(b, c, fire) ? [{ fire, t }] : [];
    }),
  );

/**
 * What a foe with a shot to take does instead: covering fire if it would catch two or more, else,
 * for a shooter or a leader with two others up to follow it, a pin on the most dangerous of the crew
 * who isn't behind heavy cover, one a turn for the side.
 */
export function fireFor(b: Battle, c: Combatant, role: Role): Fire | null {
  if (role.fights === 'rusher' && !role.leads) return null;
  const rake = bestRake(b, c, 2);
  if (rake) return rake.fire;
  const others = b.combatants.filter((x) => x !== c && x.side === c.side && isUp(x));
  if (others.length < 2 || b.combatants.some((x) => x.side !== c.side && x.pinned)) return null;
  const bare = pins(b, c).filter(({ t }) => spotOf(b, t)?.cover !== 'heavy');
  return most(bare, ({ t }) => threat(b, t))?.fire ?? null;
}

/** How much better than a shot they must look, as a kill is worth more than a delay. */
const RAKE_WORTH = 1.1;
const PIN_WORTH = 1.5;

/** Covering fire or a pin that one of the crew would do better with than a shot worth so much. */
export function betterFire(b: Battle, c: Combatant, shot: number): FireAction | null {
  const alone = shot * c.attacksPerAction;
  const rake = bestRake(b, c, 1);
  if (rake && rake.worth > alone * RAKE_WORTH) return { ...rake.fire, actor: c.id };
  let pin: Pin | null = null;
  let least = alone * PIN_WORTH;
  for (const { fire, t } of pins(b, c)) {
    const worth = pinChance(t) * pinCost(b, t, least / pinChance(t));
    if (worth > least) [pin, least] = [fire, worth];
  }
  return pin && { ...(pin as Pin), actor: c.id };
}
