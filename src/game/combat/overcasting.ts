// CWN SRD 6.1.3.3, adapted for fantasy in docs/rules-adaptation.md, Hardcore options.
// Mortal wounds use the WWN SRD 2.5.1 combat clock.
import { overcastTable } from '../../data/overcasting.ts';
import { overcast } from '../../rules/cwn/magic.ts';
import { addStrain } from '../../rules/strain.ts';
import { say } from './log.ts';
import type { Battle, Combatant } from './types.ts';

export function overcastFallout(b: Battle, actor: Combatant, level: number): void {
  if (!actor.strain) return;
  const result = overcast(b.rng, overcastTable, {
    cast: (actor.skills.magic ?? 0) - (level - 1),
    con: actor.modifiers.con,
    day: false,
  });
  if (actor.status === 'dead' || actor.status === 'dying' || actor.status === 'stable') return;
  if (result.outcome === 'death' || result.outcome === 'mortal') {
    Object.assign(actor, { hp: 0, status: 'dying', fellRound: b.round });
    say(b, `${actor.name} overcasts (${result.total}) and falls mortally wounded.`);
    return;
  }
  say(b, `${actor.name} overcasts (${result.total}). ${result.text}.`);
  if (actor.strain.strain + result.strain > actor.strain.max) {
    actor.strain = { ...actor.strain, strain: actor.strain.max, broken: true };
    Object.assign(actor, { hp: 1, status: 'out' });
    say(b, `${actor.name} passes out from System Strain and recovers at 1 HP after the fight.`);
    return;
  }
  actor.strain = addStrain(actor.strain, result.strain, 'condition').state;
  if (result.outcome === 'unconscious' && actor.status !== 'out') {
    actor.status = 'out';
    actor.overcastWakeRound = b.round + 10;
  }
  if (result.outcome === 'stunned') actor.stunned = true;
  if (result.outcome === 'lose-main') actor.overcastLoseMain = true;
}
