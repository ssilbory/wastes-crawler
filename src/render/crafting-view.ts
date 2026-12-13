// Text for crafting under way. Pure reads of game state.
import type { Project, Site } from '../data/schemas/index.ts';
import { gameSpells, type GameSpell } from '../data/spells.ts';
import type { GameData } from '../game/character/context.ts';
import { findItem, type CatalogItem } from '../game/character/items.ts';
import { daysText, tierName } from '../game/world/crafting.ts';
import { forgedName, makeName } from '../game/world/forging.ts';
import type { World } from '../game/world/types.ts';

/** "Snag: mastercrafted Spear, 3 days left, at the workshop in Rubblegate". */
export function projectText(w: World, data: GameData, p: Project): string {
  // Projects only ever name items and towns that exist; an older save may name a fallen crafter.
  const crafter = [...w.members, ...w.benched].find((m) => m.id === p.crafter);
  const name = crafter?.character.name ?? 'A lost crafter';
  const item = (findItem(data, p.item) as CatalogItem).name;
  const town = data.content.regions.flatMap((r) => r.sites).find((s) => s.id === p.town) as Site;
  const days = `${daysText(p.daysLeft)} left`;
  const where = p.staying ? `, at the workshop in ${town.name}` : '';
  const mod = data.content.mods.find((m) => m.id === p.mod)?.name;
  const work =
    p.kind === 'mod'
      ? `${mod} on the ${item}`
      : p.kind === 'strip'
        ? `stripping ${mod} off the ${item}`
        : p.kind === 'brew'
          ? `brewing ${p.doses as number} × ${item}`
          : p.kind === 'scribe'
            ? `writing a scroll of ${(gameSpells(data.srd, data.content).find((s) => s.id === p.spell) as GameSpell).name}`
            : p.kind === 'device'
              ? `making a ${item}`
              : p.kind === 'forge'
                ? forgeText(data, p)
                : `${tierName(p.quality)}${item}${p.small ? ' (small)' : ''}`;
  if (p.failed) return `${name}: ${work}, failed; start over or go on with a flaw`;
  return `${name}: ${work}, ${days}${where}`;
}

/** "forging a +2 Long Sword (Flaming), unbalanced", or "forging a mastercrafted +1 Spear". */
function forgeText(data: GameData, p: Project): string {
  const flaws = (p.flaws ?? []).map(
    (id) => (data.content.forging.flaws.find((f) => f.id === id) as { name: string }).name,
  );
  const name = forgedName(data, p.item, p.ability);
  const make = makeName(p.quality === 'mastercrafted' ? 'mastercrafted' : 'normal');
  return `forging a ${make}+${p.bonus as number} ${name}${p.small ? ' (small)' : ''}${flaws.length ? `, ${flaws.join(', ')}` : ''}`;
}
