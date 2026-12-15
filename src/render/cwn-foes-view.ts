// The Chrome Wastes Known foes panel (docs/rules-adaptation.md, Known foes; cf. bestiary-view.ts).
import type { Npc, WastesWorld } from '../data/schemas/cwn/index.ts';
import { creatureCombatant } from '../game/cwn/combat/creatures.ts';
import { machineCombatant, npcCombatant } from '../game/cwn/combat/foes.ts';
import type { Combatant } from '../game/cwn/combat/types.ts';
import { sentryCombatant } from '../game/cwn/crawl/fight.ts';
import { findRung } from '../game/cwn/wastes/setting.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { diceText } from './bestiary-view.ts';

export interface KnownCwnFoe {
  key: string;
  name: string;
  met: number;
  beaten: number;
  /** Its numbers, or null until the crew has beaten one (Sam's call, Known foes). */
  stats: string | null;
}

const signed = (n: number) => (n < 0 ? `${n}` : `+${n}`);

/** "HP 9, Soak 2, AC 14 ranged, 12 melee, Trauma Target 7, Rifle +2 for 1d10+2, Morale 8, save 14+". */
export function foeStats(c: Combatant): string {
  const ac =
    c.rangedAc === c.meleeAc ? `AC ${c.rangedAc}` : `AC ${c.rangedAc} ranged, ${c.meleeAc} melee`;
  const times = c.attacksPerAction > 1 ? ` ×${c.attacksPerAction}` : '';
  const weapons = c.weapons.map(
    (w) =>
      `${w.name} ${signed(w.hit)}${times} for ${diceText({ ...w.damage, modifier: w.damage.modifier + w.damageBonus })}`,
  );
  return [
    `HP ${c.maxHp}`,
    ...(c.soak > 0 ? [`Soak ${c.soak}`] : []),
    ac,
    `Trauma Target ${c.traumaTarget}`,
    ...weapons,
    ...(c.mage ? [`casts ${c.mage.prepared.map((s) => s.name).join(', ')}`] : []),
    ...(c.summon ? [`summons ${c.summon.designs.map((d) => d.name).join(', ')}`] : []),
    ...(c.zombie?.undead ? ['undead'] : []),
    c.morale === null || c.boss ? 'never breaks' : `Morale ${c.morale}`,
    ...(c.kind === 'machine' ? [] : [`save ${c.physicalSave}+`]),
  ].join(', ');
}

type Foe = { name: string; c: Combatant };

/** The foe a "kind:id" key names, as a fight would set it up, or null if the content is gone. */
function foeOf(ctx: WastesContext, key: string): Foe | null {
  const [kind, id] = key.split(':') as [string, string];
  const asNpc = (n: Npc | undefined, name?: string): Foe | null =>
    n ? { name: name ?? n.name, c: npcCombatant(ctx.data, n, 0, 'close') } : null;
  const asCreature = (of: string, name?: string): Foe | null => {
    const c = ctx.content.creatures.find((x) => x.id === of);
    return c
      ? { name: name ?? c.name, c: creatureCombatant(ctx.data, ctx.rules, c, 0, 'close') }
      : null;
  };
  if (kind === 'npc') return asNpc(ctx.data.npcs.find((n) => n.id === id));
  if (kind === 'machine') {
    const m = ctx.content.machines.find((x) => x.id === id);
    return m
      ? { name: m.name, c: machineCombatant(ctx.data, ctx.rules.drones, m, 0, 'close') }
      : null;
  }
  if (kind === 'creature') return asCreature(id);
  if (kind === 'sentry') {
    const s = ctx.crawl.sentries.find((x) => x.id === id);
    return s ? { name: s.name, c: sentryCombatant(ctx.data, s) } : null;
  }
  const boss = findRung(ctx, id)?.boss;
  if (!boss) return null;
  const foe =
    'npc' in boss
      ? asNpc(
          ctx.data.npcs.find((n) => n.id === boss.npc),
          boss.name,
        )
      : asCreature(boss.creature, boss.name);
  return foe && { ...foe, c: { ...foe.c, boss: true } };
}

/** Every kind of foe the crew has met, in the order first met; numbers only for those beaten. */
export function knownCwnFoes(ctx: WastesContext, w: WastesWorld): KnownCwnFoe[] {
  return Object.entries(w.foes).flatMap(([key, seen]) => {
    const foe = foeOf(ctx, key);
    if (!foe) return [];
    return [{ key, name: foe.name, ...seen, stats: seen.beaten > 0 ? foeStats(foe.c) : null }];
  });
}
