// Crafting gear (docs/rules-adaptation.md, Crafting and modifying gear; vendor/wwn-srd/2.0 The Rules
// of the Game/2.8.0 Crafting and Modifying Gear.md, 2.8.1). A PC with Craft or the Artisan focus
// buys parts in a settlement and builds one item at a time: jury-rigged from scrap paid in loot dice
// covering a quarter of the cost, in half the time; normal at market cost; or mastercrafted at ten
// times the cost and twice the time.
// The work goes on in a town's workshop, or in camp shifts out in the wilds for a crafter carrying
// crafting tools, a portable workshop in the SRD's sense (Sam's calls).
import type { LootDice, People, Project } from '../../data/schemas/index.ts';
import { payDice } from '../../rules/loot-dice.ts';
import { builtWorkshop } from './built-services.ts';
import { gameSpells, type GameSpell } from '../../data/spells.ts';
import type { GameData } from '../character/context.ts';
import { fitSize, sizedLine, type Size } from '../character/gear.ts';
import { entryPrice, findItem, type CatalogItem, type InventoryEntry } from '../character/items.ts';
import { findPeople } from '../character/people.ts';
import type { WorldEvent } from './bus.ts';
import { note } from './members.ts';
import { craftingXpPerDay } from './hardcore.ts';
import { daysText } from './wording.ts';
import { canBrew, completeBrew, hasKit } from './brewing.ts';
import { completeScroll } from './scribing.ts';
import { completeDevice } from './enchanting.ts';
import { completeForge, forgedName } from './forging.ts';
import { completeMod, modOf } from './mods.ts';
import { regionMap } from './region.ts';
import type { TownResult } from './services.ts';
import type { Member, World } from './types.ts';
import { priceHere, spend, townHere } from './town-prices.ts';

export type Tier = Project['quality'];

/** A project's spell; only scrolls, which always name a game spell, have one. */
const spellName = (data: GameData, id: string) =>
  (gameSpells(data.srd, data.content).find((s) => s.id === id) as GameSpell).name;

const peopleOf = (data: GameData, m: Member) => findPeople(data, m.character.people) as People;
type Craftable = Extract<CatalogItem, { kind: 'weapon' | 'armor' | 'shield' | 'gear' }>;

const no = (reason: string): TownResult => ({ ok: false, reason });

/** SRD 2.8.1: an artisan; here, anyone with the Craft skill or the Artisan focus. */
export const canCraft = (m: Member) =>
  Object.hasOwn(m.character.skills, 'craft') || m.character.foci.some((f) => f.id === 'artisan');

/** Everything with a market price except gear bundles, which are bought, not built. */
export function craftable(data: GameData): Craftable[] {
  return (['weapon', 'armor', 'shield', 'gear'] as const).flatMap((kind) =>
    craftableOfKind(data, kind),
  );
}

function craftableOfKind(data: GameData, kind: Craftable['kind']): Craftable[] {
  const ids = {
    weapon: data.srd.weapons.map((x) => x.id),
    armor: data.srd.armor.filter((x) => x.category !== 'shield').map((x) => x.id),
    shield: data.content.shields.map((x) => x.id),
    gear: data.srd.gear.map((x) => x.id),
  }[kind];
  return ids.flatMap((id) => {
    const item = findItem(data, id) as Craftable;
    return item.cost ? [item] : [];
  });
}

/** Quality tiers matter only for weapons, armor, and shields; other gear is built normal. */
export const tiersFor = (item: Craftable): Tier[] =>
  item.kind === 'gear' ? ['normal'] : ['jury-rigged', 'normal', 'mastercrafted'];

export function buildDays(data: GameData, item: Craftable, tier: Tier): number {
  const rules = data.content.craftingRules;
  const time = tier === 'normal' ? 1 : rules.quality[tier].time;
  return Math.max(1, Math.ceil(rules.buildDays[item.kind] * time));
}

const entryOf = (item: Craftable, tier: Tier): InventoryEntry => ({
  id: item.id,
  quantity: 1,
  location: 'stowed',
  ...(tier === 'normal' ? {} : { quality: tier }),
});

/** The listed crowns the parts cost: the item's market value at that tier. */
export const partsListed = (data: GameData, item: Craftable, tier: Tier) =>
  entryPrice(data, item, entryOf(item, tier)) / 10;

/**
 * Jury-rigged parts in loot dice: dice of the rules' size or larger whose top faces cover the
 * quarter cost, at least one (SRD 2.8.1's scrap salvage; Sam's call). A war axe takes 3d6.
 */
export function juryDice(data: GameData, item: Craftable): LootDice {
  const sides = data.content.craftingRules.quality['jury-rigged'].lootDie;
  const count = Math.max(1, Math.ceil(partsListed(data, item, 'jury-rigged') / sides));
  return { count, sides };
}

export const tierName = (tier: Tier) => (tier === 'normal' ? '' : `${tier} `);

export { daysText } from './wording.ts';

/** Every member in the world, on the bench or in the party. */
const anyone = (w: World, id: string) =>
  [...w.members, ...w.benched].find((m) => m.id === id) as Member;

/**
 * Starts a build. `size` is for armor only (docs/rules-adaptation.md, Small armor); left out, it
 * fits the crafter's own people, and any crafter can ask for either size.
 */
export function startProject(
  w: World,
  data: GameData,
  crafterId: string,
  itemId: string,
  tier: Tier,
  size?: Size,
): TownResult {
  if (w.encounter) return no('Settle the encounter first.');
  townHere(w, data);
  const m = w.members.find((x) => x.id === crafterId && !x.dead);
  if (!m) throw new Error(`no living party member ${crafterId}`);
  const item = craftable(data).find((i) => i.id === itemId);
  if (!item) throw new Error(`${itemId} can't be crafted`);
  const name = m.character.name;
  if (!canCraft(m)) return no(`${name} has no Craft skill.`);
  if (w.projects.some((p) => p.crafter === m.id)) return no(`${name} is already making something.`);
  if (!tiersFor(item).includes(tier)) return no(`${item.name} is only ever made normal.`);
  if (size === 'small' && item.kind !== 'armor') return no(`${item.name} isn't made small.`);
  // Jury-rigged parts are paid in loot dice, any short in crowns at their top face, like a mod's.
  const cost = tier === 'jury-rigged' ? juryDice(data, item) : null;
  const dice = cost ? payDice(w.loot, cost) : null;
  const listed = dice ? dice.crowns : partsListed(data, item, tier);
  const price = priceHere(w, data, listed);
  if (!spend(w, data, listed))
    return no(
      cost && dice
        ? `The parts take ${cost.count}d${cost.sides} in loot dice; the ${dice.short} short cost ${price} crowns.`
        : `The parts cost ${price} crowns.`,
    );
  if (dice) w.loot = dice.left;
  const small = sizedLine(data, entryOf(item, tier), size ?? fitSize(peopleOf(data, m)));
  const days = buildDays(data, item, tier);
  w.projects.push({
    crafter: m.id,
    kind: 'gear',
    item: item.id,
    quality: tier,
    ...(small.small ? { small: true as const } : {}),
    daysLeft: days,
    town: townHere(w, data).id,
    staying: false,
  });
  note(w, `${name} starts on a ${tierName(tier)}${item.name}: ${daysText(days)} of work.`);
  return { ok: true };
}

/**
 * Work on a project, a day unless said otherwise. Each whole day finished is worth XP to the
 * crafter so they keep pace with those out fighting; the finished item goes to the crafter's pack.
 */
export function workOn(w: World, data: GameData, p: Project, days = 1): void {
  // A failed forging waits on its smith to start over or go on with a flaw.
  if (p.failed) return;
  const crafter = anyone(w, p.crafter);
  const left = Math.max(0, p.daysLeft - days);
  // XP comes in half points, so a half day's shift pays when the day it starts is done.
  const finished = Math.ceil(p.daysLeft) - Math.ceil(left);
  const xp =
    crafter.character.xp + finished * craftingXpPerDay(w, data.content.craftingRules.xpPerDay);
  crafter.character = { ...crafter.character, xp };
  p.daysLeft = left;
  if (p.daysLeft > 0) return;
  w.projects = w.projects.filter((x) => x !== p);
  if (p.kind === 'brew') {
    completeBrew(w, data, p, crafter);
    return;
  }
  if (p.kind === 'scribe') {
    completeScroll(w, data, p, crafter);
    return;
  }
  if (p.kind === 'device') {
    completeDevice(w, data, p, crafter);
    return;
  }
  if (p.kind === 'forge') {
    completeForge(w, data, p, crafter);
    return;
  }
  if (p.kind !== 'gear') {
    completeMod(w, data, p);
    return;
  }
  const m = anyone(w, p.crafter);
  const item = findItem(data, p.item) as Craftable;
  const entry: InventoryEntry = {
    ...entryOf(item, p.quality),
    ...(p.small ? { small: true as const } : {}),
    // The creator's first mod on a mastercrafted item needs no maintenance (SRD 2.8.1).
    ...(p.quality === 'mastercrafted' ? { maker: m.character.id } : {}),
  };
  const inventory = m.character.inventory;
  // Plain gear stacks; weapons, armor, and shields keep a line each for their tier.
  const same =
    item.kind === 'gear'
      ? inventory.findIndex((e) => e.id === entry.id && e.location === 'stowed')
      : -1;
  m.character = {
    ...m.character,
    inventory:
      same < 0
        ? [...inventory, entry]
        : inventory.map((e, i) => (i === same ? { ...e, quantity: e.quantity + 1 } : e)),
  };
  note(w, `${m.character.name} finishes the ${tierName(p.quality)}${item.name}.`);
}

export function abandonProject(w: World, data: GameData, crafterId: string): TownResult {
  const p = w.projects.find((x) => x.crafter === crafterId);
  if (!p) return no('Nothing is under way.');
  w.projects = w.projects.filter((x) => x !== p);
  const item = findItem(data, p.item) as Craftable;
  note(w, `${anyone(w, crafterId).character.name} gives up on the ${item.name}.`);
  return { ok: true };
}

/** A town's workshop; villages have none but one the party built, which is its own to use. */
export function workshopHere(w: World, data: GameData): { owned: boolean } | null {
  const town = townHere(w, data);
  if (builtWorkshop(w, town.id)) return { owned: true };
  return town.size === 'village' ? null : { owned: w.workshops.includes(town.id) };
}

export function buyWorkshop(w: World, data: GameData): TownResult {
  if (w.encounter) return no('Settle the encounter first.');
  const shop = workshopHere(w, data);
  const town = townHere(w, data);
  if (!shop) return no(`${town.name} has no workshop.`);
  if (shop.owned) return no(`The party already owns the workshop in ${town.name}.`);
  const listed = data.content.craftingRules.workshop.price;
  const price = priceHere(w, data, listed);
  if (!spend(w, data, listed)) return no(`The workshop costs ${price} crowns.`);
  w.workshops.push(town.id);
  note(w, `The party buys the workshop in ${town.name}.`);
  return { ok: true };
}

/** Whether a member carries crafting tools, anywhere on them. */
export const hasTools = (data: GameData, m: Member) =>
  m.character.inventory.some((e) => e.id === data.content.craftingRules.tools.id);

/** The tools a project is worked with in camp: a brew's or a scroll's own kit (Sam's call). */
const projectTools = (data: GameData, p: Pick<Project, 'kind'>): string =>
  p.kind === 'brew'
    ? data.content.alchemy.kit.id
    : p.kind === 'scribe'
      ? data.content.scrolls.kit
      : data.content.craftingRules.tools.id;

export const carriesFor = (data: GameData, m: Member, p: Project) =>
  m.character.inventory.some((e) => e.id === projectTools(data, p));

/**
 * The work a party member could do in a camp shift out in the wilds: their own build or mod, not
 * a strip (stripping needs the workshop), with its tools in their pack: crafting tools, or the
 * kit a brew or a scroll takes. Null if there is none.
 */
export function campProject(w: World, data: GameData, m: Member): Project | null {
  if (regionMap(data, w.region).siteAt(w.position) !== undefined || w.dungeon) return null;
  const p = w.projects.find(
    (x) => x.crafter === m.id && x.kind !== 'strip' && !x.staying && !x.failed,
  );
  return p && carriesFor(data, m, p) ? p : null;
}

/** Camp uses the same Craft shift for a batch started in town (docs/rules-adaptation.md, Brewing). */
export function campBrew(w: World, data: GameData, m: Member) {
  const batch = w.projects.find((p) => p.crafter === m.id);
  const name = m.character.name;
  if (!batch && hasKit(data, m)) {
    const reason = canBrew(data, m)
      ? `${name} has no batch underway. Start one in a settlement under Workshop → Brew.`
      : `${name} needs the Alchemy skill to brew.`;
    return { batch, reason };
  }
  if (batch?.kind !== 'brew' || batch.staying) return null;
  if (!hasKit(data, m))
    return { batch, reason: `${name} needs an ${data.content.alchemy.kit.name}.` };
  const where = w.dungeon ? 'Leave the dungeon and camp in the wilds' : 'Camp outside a settlement';
  const reason = campProject(w, data, m) ? null : `${where} to continue brewing.`;
  return { batch, reason };
}

/** A camp quarter spent crafting: half a day off the build (Sam's call). */
export function craftShift(w: World, data: GameData, m: Member): void {
  const p = campProject(w, data, m);
  const name = m.character.name;
  if (!p) {
    note(
      w,
      campBrew(w, data, m)?.reason ??
        `${name} has nothing to work on here${hasTools(data, m) ? '' : ' without tools'}.`,
    );
    return;
  }
  workOn(w, data, p, data.content.craftingRules.shiftDays);
  if (w.projects.includes(p)) note(w, `${name} works on ${workName(data, p)}.`);
}

function workName(data: GameData, p: Project): string {
  const item = (findItem(data, p.item) as CatalogItem).name;
  if (p.kind === 'brew') return `a brew of ${item}`;
  if (p.kind === 'scribe') return `a scroll of ${spellName(data, p.spell as string)}`;
  if (p.kind === 'device') return `the ${item}`;
  if (p.kind === 'forge')
    return `the ${tierName(p.quality)}+${p.bonus as number} ${forgedName(data, p.item, p.ability)}`;
  return p.kind === 'mod'
    ? `${modOf(data, p.mod as string).name} for the ${item}`
    : `the ${tierName(p.quality)}${item}`;
}

/** The crafting bus listener: each day, crafters who stayed behind at a workshop work a day. */
export function craftingListener(w: World, data: GameData, e: WorldEvent): void {
  if (e.kind !== 'day-passed') return;
  for (const p of [...w.projects]) if (p.staying) workOn(w, data, p);
}
