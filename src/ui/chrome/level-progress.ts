import type { Operator } from '../../data/schemas/cwn/index.ts';
import { FAST_XP } from '../../rules/cwn/advancement.ts';

/** The same pending choices drive the menu cue and the controls at the rig. */
export function hasLevelChoices(o: Operator): boolean {
  return o.skillPoints > 0 || o.pendingFoci > 0 || o.pendingEdges > 0;
}

export function crewLabel(crew: Operator[]): string {
  return crew.some(hasLevelChoices) ? 'Crew and rig · Level ups' : 'Crew and rig';
}

/** XP is cumulative (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 2.7.0). */
export function levelProgress(o: Operator): string {
  const next = FAST_XP[o.level];
  const goal = next === undefined ? 'Maximum level' : `Level ${o.level + 1} at ${next} XP`;
  return `Level ${o.level} · ${o.xp} XP · ${goal}`;
}
