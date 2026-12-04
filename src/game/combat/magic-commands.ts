// Spell and art commands (vendor/wwn-srd/2.0 The Rules of the Game/2.4.0 Combat.md): who or what
// a piece of combat magic can be aimed at, and the choices that cast it. Scrolls reuse these.
import type { CombatMagic } from '../../data/schemas/index.ts';
import type { Choice, Command } from './commands.ts';
import { canUse, magicName } from './spells.ts';
import { healerCost, strainOn } from './hardcore.ts';
import { spellLevel } from './spell-level.ts';
import { isUp } from './targeting.ts';
import type { Battle, Combatant } from './types.ts';

/** A combatant's name, with its slot when it's a monster that may share the name. */
export function describe(c: Combatant): string {
  return c.kind === 'monster' ? `${c.name} [${c.row + 1}-${c.column + 1}]` : c.name;
}

/** Targets for a spell or art: combatants, row numbers, or 'all' for a whole side. */
function magicTargets(b: Battle, actor: Combatant, m: CombatMagic): (Combatant | number | 'all')[] {
  const foes = b.combatants.filter((c) => c.side !== actor.side && isUp(c));
  const allies = b.combatants.filter((c) => c.side === actor.side && isUp(c));
  switch (m.target) {
    case 'enemies':
    case 'allies':
    case 'place':
      return ['all'];
    // Extirpate Arcana and Scorn the Fetters of Earth: anyone not dead or gone.
    case 'any':
      return b.combatants.filter((c) => c.status !== 'dead' && c.status !== 'fled');
    case 'wounded-ally':
      return b.combatants.filter(
        (c) =>
          c.side === actor.side &&
          (c.status === 'dying' || c.status === 'stable' || (isUp(c) && c.hp < c.maxHp)),
      );
    case 'enemy':
      return foes;
    case 'enemy-row':
      return [...new Set(foes.map((f) => f.row))].sort();
    case 'ally':
      return allies;
    case 'ally-not-self':
      return allies.filter((a) => a.id !== actor.id);
    case 'self':
      return [actor];
    case 'none':
      return [];
  }
}

export function magicCommand(b: Battle, actor: Combatant, m: CombatMagic): Command[] {
  // Smite the Wicked rides on an attack instead (smiteCommands).
  if (m.effect.kind === 'smite-wicked') return [];
  const choices = magicTargets(b, actor, m).flatMap((t): Choice[] => {
    const target = typeof t === 'object' ? t : undefined;
    const label =
      t === 'all'
        ? m.target === 'place'
          ? 'Cast it'
          : 'Everyone'
        : typeof t === 'number'
          ? `Row ${t + 1}`
          : describe(t);
    const where = target ? { target: target.id } : typeof t === 'number' ? { row: t } : {};
    const paid = canUse(b, actor, m, false, target?.id);
    const extra =
      !paid &&
      m.source === 'spell' &&
      (t !== 'all' || b.hardcore.noStrainCasting) &&
      canUse(b, actor, m, true, target?.id);
    if (!paid && !extra) return [];
    return [
      {
        label: label + targetStrainLabel(b, actor, m, target),
        ...(target ? { targetId: target.id } : {}),
        action: { kind: 'cast', magic: m.id, ...where, ...(extra ? { strain: true } : {}) },
      },
    ];
  });
  if (choices.length === 0) return [];
  const extra = choices.some((c) => c.action.kind === 'cast' && c.action.strain);
  const suffix = extra
    ? b.hardcore.noStrainCasting
      ? ' (overcast, risk of System Strain or injury)'
      : ` (${spellLevel(b, m.id)} System Strain to caster)`
    : '';
  return [
    {
      key: `magic:${m.id}`,
      group: 'magic',
      label: magicName(b, m.id) + suffix + spellStrainLabel(m),
      choices,
    },
  ];
}

export function spellStrainLabel(m: CombatMagic): string {
  const effect = m.effect;
  if (effect.kind === 'fleet') return ` (${effect.strain} System Strain per affected ally)`;
  if (effect.kind === 'echo') return ` (${effect.strain} System Strain per extra attack)`;
  return '';
}

export function targetStrainLabel(
  b: Battle,
  actor: Combatant,
  m: CombatMagic,
  target: Combatant | undefined,
): string {
  const e = m.effect;
  if (!target) return '';
  if (e.kind === 'vitality' && target.strain)
    return ` (${e.strain} System Strain to ${target.name})`;
  if (e.kind !== 'heal' && e.kind !== 'touch-heal') return '';
  const costs = [];
  const patient = target.strain ? strainOn(b, actor, target, e.kind, e.strain) : 0;
  const healer = actor !== target && actor.strain ? healerCost(b, e.kind) : 0;
  if (patient > 0) costs.push(`${patient} System Strain to ${target.name}`);
  if (healer > 0) costs.push(`${healer} System Strain to caster`);
  return costs.length > 0 ? ` (${costs.join(', ')})` : '';
}
