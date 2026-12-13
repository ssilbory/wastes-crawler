// At the rig, as for trade and deck selection. Worn armor and accessories are separate
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 3.3.1–2). Decks use 3.7.0.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { useDeck } from '../hacking.ts';
import { busy } from './sites.ts';
import type { WastesContext } from './world.ts';

/** Change only the campaign copy of an operator, keeping the spare in their pack. */
export function equip(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  kind: 'armor' | 'deck',
  id: string | null,
): string | null {
  const stop = busy(w);
  if (stop) return stop;
  const o = w.crew.find((member) => member.id === operatorId);
  if (!o) return 'no such operator';
  if (kind === 'deck') {
    const result = useDeck(ctx.data, o, id);
    if (!result.ok) return result.reason;
    w.crew = w.crew.map((member) => (member === o ? result.operator : member));
  } else {
    if (id !== null) {
      const armor = ctx.data.armor.find((a) => a.id === id);
      if (!armor || armor.kind === 'accessory') return 'choose a suit or outfit';
      if (!o.inventory.some((i) => i.kind === 'armor' && i.id === id))
        return 'they don’t carry that armor';
    }
    w.crew = w.crew.map((member) => (member === o ? { ...o, worn: id } : member));
  }
  return null;
}
