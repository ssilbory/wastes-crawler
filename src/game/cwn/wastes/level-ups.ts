// Levels the crew has gained but not yet looked at (vendor/cwn-srd/ 2.7.1, taken in
// crawl/ladder.ts's award): each operator's level and hit points before them, for the level-up
// dialog to show what the levels brought.
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';

/** Keeps, for each operator who went up, what they were before the first level not yet seen. */
export function noteLevelUps(w: WastesWorld, before: readonly Operator[]): void {
  for (const o of w.crew) {
    const was = before.find((b) => b.id === o.id);
    if (was && o.level > was.level) w.levelUps[o.id] ??= { level: was.level, maxHp: was.maxHp };
  }
}

/** The level-up dialog was seen: its operator's levels are old news. */
export function seeLevelUp(w: WastesWorld, id: string): void {
  w.levelUps = Object.fromEntries(Object.entries(w.levelUps).filter(([k]) => k !== id));
}
