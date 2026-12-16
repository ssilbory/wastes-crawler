// At the rig, as for trade and deck selection. Worn armor and accessories are separate
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 3.3.1–2). Decks use 3.7.0.
import type { Operator, OperatorItem, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { useDeck, fileSlots } from '../hacking.ts';
import { busy } from './sites.ts';
import { elsewhere } from './party.ts';
import type { WastesContext } from './world.ts';

/** The operator in this armor, by id and, for a modded suit, its serial; null for none. */
export function wearing(o: Operator, id: string | null, serial?: string): Operator {
  const out: Operator = { ...o, worn: id };
  delete out.wornSerial;
  if (id !== null && serial !== undefined) out.wornSerial = serial;
  return out;
}

/** Change only the campaign copy of an operator, keeping the spare in their pack. */
export function equip(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  kind: 'armor' | 'deck',
  id: string | null,
  serial?: string,
): string | null {
  const stop = busy(w) ?? elsewhere(w, operatorId);
  if (stop) return stop;
  const o = w.crew.find((member) => member.id === operatorId);
  if (!o) return 'no such operator';
  if (kind === 'deck') {
    const result = useDeck(ctx.data, o, id, fileSlots(w, o));
    if (!result.ok) return result.reason;
    w.crew = w.crew.map((member) => (member === o ? result.operator : member));
  } else {
    if (id !== null) {
      const armor = ctx.data.armor.find((a) => a.id === id);
      if (!armor || armor.kind === 'accessory') return 'choose a suit or outfit';
      if (!o.inventory.some((i) => i.kind === 'armor' && i.id === id && i.serial === serial))
        return 'they don’t carry that armor';
    }
    w.crew = w.crew.map((member) => (member === o ? wearing(o, id, serial) : member));
  }
  return null;
}

/** Older saves could retain a loadout after selling or putting away the active deck. */
export function clearMissingDeck(o: Operator): Operator {
  if (o.inventory.some((i) => i.kind === 'deck' && i.id === o.deck)) return o;
  return { ...o, deck: null, loaded: [] };
}

/** Selling or handing over the last equipped copy, or the modded suit worn, takes it out of use. */
export function takeOne(o: Operator, item: OperatorItem): Operator {
  const inventory = o.inventory.flatMap((i) =>
    i !== item ? [i] : i.quantity > 1 ? [{ ...i, quantity: i.quantity - 1 }] : [],
  );
  const stillWorn = inventory.some(
    (i) => i.kind === 'armor' && i.id === o.worn && i.serial === o.wornSerial,
  );
  return clearMissingDeck(stillWorn ? { ...o, inventory } : wearing({ ...o, inventory }, null));
}
