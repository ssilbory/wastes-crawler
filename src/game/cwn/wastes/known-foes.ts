// The kinds of foe the crew has met and beaten, kept for the Known foes panel, as the fantasy
// game's bestiary keeps the monsters the party has named (src/game/world/bestiary.ts).
import type { WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Crawl } from '../crawl/levels.ts';
import type { WastesContext } from './world.ts';

/** A road or crawl line's kind of foe: "npc:id", "machine:id", or "creature:id". */
export const encounterKey = (e: Pick<WastesEncounter, 'kind' | 'id'>): string =>
  `${e.kind}:${e.id}`;

/** The kinds of foe a crawl fight puts up: its foes' line, a sentry gun, and a rung's boss. */
export function crawlFightKeys(ctx: WastesContext, fight: NonNullable<Crawl['fight']>): string[] {
  const rung = fight.rung ? ctx.ladder.rungs.find((r) => r.id === fight.rung) : undefined;
  return [
    ...(rung?.boss ? [`boss:${rung.id}`] : []),
    ...(fight.foes ? [encounterKey(fight.foes)] : []),
    ...(fight.sentry ? [`sentry:${fight.sentry}`] : []),
  ];
}

const entry = (w: WastesWorld, key: string) => (w.foes[key] ??= { met: 0, beaten: 0 });

/** Counts one meeting with each kind of foe. */
export function noteMet(w: WastesWorld, keys: readonly string[]): void {
  for (const key of keys) entry(w, key).met += 1;
}

/** Counts one fight won against each kind of foe, and a meeting a first-version save missed. */
export function noteBeaten(w: WastesWorld, keys: readonly string[]): void {
  for (const key of keys) {
    const e = entry(w, key);
    e.beaten += 1;
    e.met = Math.max(e.met, e.beaten);
  }
}
