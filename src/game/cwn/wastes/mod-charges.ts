// What the combat mods have left between fights (docs/rules-adaptation.md, Chrome Wastes: Gear mods;
// vendor/cwn-srd/ 3.3.4, 3.4.5): kept on the fitted mod, and fresh again after an hour of game time.
import type { FittedMod, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Combatant } from '../combat/types.ts';
import { MODDED_WEAPON } from '../combat/weapon-lines.ts';
import { isWorn } from '../mod-effects.ts';

type Item = Operator['inventory'][number];

/** An item with one more use of a mod counted, and its hour's rest to begin. */
function used(item: Item, { mod, rest }: { mod: string; rest: number }): Item {
  const mods = (item.mods as FittedMod[]).map((m) =>
    m.id === mod ? { ...m, used: { times: (m.used?.times ?? 0) + 1, minutes: rest } } : m,
  );
  return { ...item, mods };
}

/** The suit an operator wears has had its try at stabilizing them. */
export const suitTried = (o: Operator, suit: { mod: string; rest: number }): Operator => ({
  ...o,
  inventory: o.inventory.map((i) => (isWorn(o, i) ? used(i, suit) : i)),
});

/** An operator's gear after a fight: the cells they lit, and their suit's try. */
export function modsAfterFight(o: Operator, c: Combatant): Operator {
  const inventory = o.inventory.map((i) => {
    if (i.serial === undefined) return i;
    const cells = c.weapons.find((w) => w.id === `${MODDED_WEAPON}${i.serial}`)?.heat;
    return cells?.lit ? used(i, cells) : i;
  });
  const out = { ...o, inventory };
  return c.biomonitor?.tried ? suitTried(out, c.biomonitor) : out;
}

function rested(m: FittedMod, minutes: number): FittedMod {
  if (!m.used) return m;
  const left = m.used.minutes - minutes;
  if (left > 0) return { ...m, used: { ...m.used, minutes: left } };
  const fresh = { ...m };
  delete fresh.used;
  return fresh;
}

/** Game time passes for the whole crew's used mods. */
export function restMods(w: WastesWorld, minutes: number): void {
  const worn = (i: Item) => (i.mods ?? []).some((m) => m.used);
  const rest = (i: Item) =>
    worn(i) ? { ...i, mods: (i.mods as FittedMod[]).map((m) => rested(m, minutes)) } : i;
  w.crew = w.crew.map((o) =>
    o.inventory.some(worn) ? { ...o, inventory: o.inventory.map(rest) } : o,
  );
}
