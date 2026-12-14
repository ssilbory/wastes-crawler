// How a wastes encounter looks before the crew meets it, as the fantasy's threat-view.ts words its
// trial fights (src/game/cwn/wastes/threat.ts), with a danger word for each (Sam's call,
// docs/rules-adaptation.md, Threat readout). Pure.
import type { ThreatDanger } from '../data/schemas/cwn/index.ts';
import type { FightWay, Trial } from '../game/cwn/wastes/threat.ts';

const percent = (n: number) => `${Math.round(n * 100)}%`;

const WAY: Record<Exclude<FightWay, 'only'>, string> = {
  foot: 'On foot',
  rig: 'From the rig',
};

/** The first danger whose odds the trials meet; the last meets any (its schema says so). */
export function dangerWord(dangers: readonly ThreatDanger[], t: Trial): string {
  const meets = (d: ThreatDanger) =>
    t.winRate >= d.minWinRate && (d.downBelow === undefined || t.downRate < d.downBelow);
  return (dangers.find(meets) as ThreatDanger).word;
}

/** Lines weighed for this key, or null while the trials for it still run. */
export function currentThreat(
  shown: { key: string; lines: string[] } | null,
  key: string | null,
): string[] | null {
  return shown && shown.key === key ? shown.lines : null;
}

/** "On foot, risky: the crew wins 82% of trial fights, and someone goes down in 45%." */
export function threatLines(dangers: readonly ThreatDanger[], trials: readonly Trial[]): string[] {
  return trials.map((t) => {
    const word = dangerWord(dangers, t);
    const exit = t.foughtOn
      ? ', fighting on rather than driving away once their vehicles are wrecked'
      : '';
    const odds = `the crew wins ${percent(t.winRate)} of trial fights, and someone goes down in ${percent(t.downRate)}${exit}.`;
    return t.way === 'only'
      ? `${word.charAt(0).toUpperCase()}${word.slice(1)}: ${odds}`
      : `${WAY[t.way]}, ${word}: ${odds}`;
  });
}
