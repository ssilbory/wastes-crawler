// The Graced's actions in a fight (vendor/cwn-srd/ 6.3.1.1 Blades of Will, Alacrity) and Enhanced
// Reflexes (3.6.7.7), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes Graced).
import type { Battle, Combatant } from './types.ts';
import { isBlade } from './weapon-lines.ts';

export type GracedAction =
  /** Enhanced Reflexes or Alacrity: a bonus Main action (and Move, from II) once the Main is spent. */
  | { kind: 'reflexes'; actor: string }
  /** Blades of Will, an On Turn action: conjure one of the kit's blades, by index. */
  | { kind: 'conjure'; actor: string; blade: number };

export const isGracedAction = (a: { kind: string }): a is GracedAction =>
  a.kind === 'reflexes' || a.kind === 'conjure';

export function gracedWhyNot(b: Battle, actor: Combatant, a: GracedAction): string | null {
  if (a.kind === 'reflexes') {
    const r = actor.reflexes;
    if (!r) return 'no reflexes to call on';
    if (r.uses < 1) return 'their reflexes are spent this fight';
    if (r.usedRound === b.round) return 'once a round';
    return actor.mainUsed ? null : 'take the Main action first';
  }
  const kit = actor.graced;
  if (!kit || kit.blades.length === 0) return 'no Blades of Will';
  if (!kit.blades[a.blade]) return 'no such blade';
  return kit.conjuredRound === b.round ? 'a blade a turn' : null;
}

/** Takes the action; the caller has checked gracedWhyNot. */
export function gracedAct(b: Battle, actor: Combatant, a: GracedAction): void {
  if (a.kind === 'reflexes') {
    const r = actor.reflexes as NonNullable<Combatant['reflexes']>;
    r.uses -= 1;
    r.usedRound = b.round;
    r.action = true;
    actor.mainUsed = false;
    if (r.move) actor.moveUsed = false;
    b.log.push(`${actor.name} moves in a blur: another action${r.move ? ' and a move' : ''}.`);
    return;
  }
  const kit = actor.graced as NonNullable<Combatant['graced']>;
  const blade = kit.blades[a.blade] as Combatant['weapons'][number];
  kit.conjuredRound = b.round;
  // A new blade takes the old one's place, after the weapons carried.
  actor.weapons = [...actor.weapons.filter((w) => !isBlade(w)), { ...blade }];
  b.log.push(`${actor.name} conjures a ${blade.name}.`);
}
