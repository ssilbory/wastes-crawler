// What a won fight pays: the defeated enemies' loot dice (docs/rules-adaptation.md, Loot dice),
// their components, the butcher's cuts, now and then a weapon or suit of armor (Gear drops), which
// costs some of the dice, and now and then a potion (Potions: Drops); hirelings take their shares
// as the dice are won.
import type { LootDice } from '../../data/schemas/index.ts';
import { cutLoot } from '../../rules/gear-drops.ts';
import type { GameData } from '../character/context.ts';
import { butcher } from './butcher.ts';
import { componentDrops } from './components.ts';
import { dropGear, type DropContext } from './gear-drops.ts';
import { note } from './members.ts';
import { dropPotion } from './potion-drops.ts';
import { accrueShares } from './npcs.ts';
import { pickUp } from './party-load.ts';
import { addLoot } from './shop.ts';
import type { World } from './types.ts';

/**
 * The loot dice and components the defeated enemies drop (docs/rules-adaptation.md, Loot dice).
 * Given what the fight was worth, humanoids may also drop gear (Gear drops).
 */
export function winnings(
  w: World,
  data: GameData,
  enemies: readonly (readonly string[])[],
  worth?: DropContext,
): void {
  butcher(w, data, enemies.flat());
  spoils(w, data, enemies, worth);
}

/**
 * Everything the defeated drop but their meat: loot dice, components, and now and then gear or a
 * potion. A boss's spoils wait in a locked chest (chests.ts).
 */
export function spoils(
  w: World,
  data: GameData,
  enemies: readonly (readonly string[])[],
  worth?: DropContext,
): void {
  const won = enemies.flatMap((row) =>
    row.flatMap((id) => {
      const loot = data.content.monsterCombat.find((m) => m.id === id)?.loot;
      return loot ? [loot] : [];
    }),
  );
  // The item comes first, so the dice picked up after it feel its weight.
  const value = worth ? dropGear(w, data, enemies.flat(), worth) : 0;
  if (worth) dropPotion(w, data, enemies.flat(), worth);
  const dice = value > 0 ? cutLoot(won, value, data.content.craftingRules.drops.lootKept) : won;
  // Too much to carry waits on the party to choose what to leave (Party stash).
  const kept = pickUp(w, data, () => {
    componentDrops(w, data, enemies.flat());
    addLoot(w, dice);
    const text = lootTaken(dice);
    if (text) note(w, `The party takes ${text} of loot.`);
  });
  accrueShares(w, data, kept);
}

/** "2d6 + 1d8", the dice by size, or empty for none. */
function lootTaken(dice: readonly LootDice[]): string {
  const total = new Map<number, number>();
  for (const d of dice) total.set(d.sides, (total.get(d.sides) ?? 0) + d.count);
  return [...total].map(([sides, count]) => `${count}d${sides}`).join(' + ');
}
