// Linked magic items on an operator in a fight (vendor/cwn-srd/ 6.4.3: no action needed for
// weapons and wards; a wand takes the Main action), with Sam's calls in docs/rules-adaptation.md
// (Chrome Wastes magic items).
import type { Operator, Spell, SpellRule, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Combatant, WandKit } from '../combat/types.ts';
import { ferocious, magicWeaponLine } from '../combat/weapon-lines.ts';
import { hasTrait } from '../race.ts';
import { operatorSheet } from '../sheet.ts';
import { wearing } from './inventory.ts';
import { itemOf, linkedTo, wardOf } from './links.ts';
import { pack } from './party.ts';
import type { WastesContext } from './world.ts';

/** Puts the operator's linked weapons, armor, wards, and wands on their combatant. */
export function equipMagic(ctx: WastesContext, w: WastesWorld, o: Operator, op: Combatant): void {
  const sheet = operatorSheet(ctx.data, ctx.rules, o);
  for (const m of linkedTo(w, o.id)) {
    const item = itemOf(ctx, m.item);
    if (item?.kind === 'weapon') {
      const line = magicWeaponLine(
        ctx.data,
        o,
        sheet.numbers.attackBonus,
        sheet.modifiers,
        item,
        m.uid,
      );
      if (line) op.weapons.push(...ferocious([line], hasTrait(ctx.rules, o, 'ferocity')));
    }
    if (item?.kind === 'armor') {
      // Worn in place of their own armor where it's better.
      const n = operatorSheet(ctx.data, ctx.rules, wearing(o, item.base)).numbers;
      op.rangedAc = Math.max(op.rangedAc, n.rangedAc + item.bonus);
      op.meleeAc = Math.max(op.meleeAc, n.meleeAc + item.bonus);
      op.soak = Math.max(op.soak, n.soak);
    }
    if (item?.kind === 'wand') op.wands.push(wandOf(ctx, m.uid, item, m.charges as number));
  }
  const ward = (k: Parameters<typeof wardOf>[3]) => wardOf(ctx, w, o.id, k);
  op.physicalSave -= ward('physical');
  op.evasionSave -= ward('evasion');
  op.mentalSave -= ward('mental');
  op.luckSave -= ward('luck');
  op.rangedAc += ward('ac');
  op.meleeAc += ward('ac');
  op.soak += ward('soak');
}

function wandOf(
  ctx: WastesContext,
  uid: string,
  item: { name: string; spell: string; level: number },
  charges: number,
): WandKit {
  // The catalogue's wands hold played spells, and played spells are SRD spells (cwn-check).
  const spell = ctx.data.spells.find((s) => s.id === item.spell) as Spell;
  const rule = ctx.rules.magic.spells.find((r) => r.id === item.spell) as SpellRule;
  return {
    uid,
    name: item.name,
    level: item.level,
    charges,
    spell: { id: item.spell, name: spell.name, effort: spell.effort, rule },
  };
}

/** After a fight, the wands' charges go back to what the group holds. */
export function wandsAfterFight(w: WastesWorld, fighters: readonly Combatant[]): void {
  const left = new Map(fighters.flatMap((c) => c.wands.map((x) => [x.uid, x.charges] as const)));
  const held = pack(w);
  held.magic = held.magic.map((m) =>
    left.has(m.uid) ? { ...m, charges: left.get(m.uid) as number } : m,
  );
}
