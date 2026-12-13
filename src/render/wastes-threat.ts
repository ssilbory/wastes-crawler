// How a wastes encounter looks before the crew meets it, as the fantasy's threat-view.ts words its
// trial fights (src/game/cwn/wastes/threat.ts). Pure.
import type { FightWay, Trial } from '../game/cwn/wastes/threat.ts';

const percent = (n: number) => `${Math.round(n * 100)}%`;

const WAY: Record<Exclude<FightWay, 'only'>, string> = {
  foot: 'On foot',
  rig: 'From the rig',
};

/** "On foot: the crew wins 82% of trial fights, and someone goes down in 45%." */
export function threatLines(trials: readonly Trial[]): string[] {
  return trials.map((t) => {
    const odds = `wins ${percent(t.winRate)} of trial fights, and someone goes down in ${percent(t.downRate)}.`;
    return t.way === 'only' ? `The crew ${odds}` : `${WAY[t.way]}: the crew ${odds}`;
  });
}
