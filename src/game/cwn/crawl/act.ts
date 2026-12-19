// What the crew does with what it finds in a crawl site (Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Locks, Traps, Loot): looting caches, working locked doors and safes with Sneak and
// lockpicks or Fix and tools, or forcing them with Exert, and disarming spotted traps with Fix.
import type {
  CrawlLoot,
  CrawlTrap,
  Operator,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Attribute } from '../../../data/schemas/index.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { roll } from '../../../rules/dice.ts';
import { ahead } from '../../../rules/grid.ts';
import type { Rng } from '../../../rules/rng.ts';
import { operatorSheet } from '../sheet.ts';
import { artSkillBonus } from '../graced.ts';
import { findJobItems } from '../jobs/progress.ts';
import { findMagic } from '../wastes/magic-items.ts';
import { storeFuel } from '../wastes/fuel.ts';
import { gain, pack } from '../wastes/party.ts';
import { addLog, replaceOperator, type WastesContext } from '../wastes/world.ts';
import { spend, springTrap, wanderCheck } from './hazards.ts';
import { unlockedDevice } from '../net/effects.ts';
import { featureKey, here, liveAt, lockKey, walkers, type Here } from './levels.ts';
import { inVehicle, raiseAlert } from './raid.ts';

const dice = (rng: Rng, d: CrawlLoot['bullets']) => (d ? Math.max(0, roll(rng, d).total) : 0);

/** Rolls a cache's or safe's loot into the stash, or what a party carries, and the lead's pack. */
export function takeLoot(ctx: WastesContext, w: WastesWorld, rng: Rng, loot: CrawlLoot): void {
  const got = {
    bullets: dice(rng, loot.bullets),
    scrap: dice(rng, loot.scrap),
    components: dice(rng, loot.components),
    fuel: dice(rng, loot.fuel),
  };
  const goods = pack(w);
  gain(w, 'bullets', got.bullets);
  gain(w, 'scrap', got.scrap);
  goods.components += got.components;
  got.fuel = storeFuel(ctx, w, got.fuel, 'spare');
  const lead = walkers(w)[0] as Operator;
  const items = loot.items.filter((i) => rng.int(1, i.odds) === 1);
  let inventory = lead.inventory;
  for (const i of items) {
    const has = inventory.find((x) => x.kind === i.kind && x.id === i.id && !x.serial);
    inventory = has
      ? inventory.map((x) => (x === has ? { ...x, quantity: x.quantity + 1 } : x))
      : [...inventory, { kind: i.kind, id: i.id, quantity: 1 }];
  }
  replaceOperator(w, lead.id, (o) => ({ ...o, inventory }));
  const implants = loot.implants.filter((i) => rng.int(1, i.odds) === 1).map((i) => ({ id: i.id }));
  goods.implants = [...goods.implants, ...implants];
  // Sam's call: magic turns up in loot, in games with magic on.
  const magic = findMagic(ctx, w, rng);
  const things = [
    ...items.map((i) => i.id),
    ...implants.map((i) => `${i.id} (cyber)`),
    ...(magic ? [magic] : []),
  ];
  addLog(
    w,
    `The crew finds ${got.bullets} bullets, ${got.scrap} scrap, ${got.components} components, and ${got.fuel} fuel${things.length ? `, and ${things.join(', ')}` : ''}.`,
  );
}

function ready(ctx: WastesContext, w: WastesWorld): string | null {
  if (!w.crawl) return 'the crew isn’t in a site';
  return w.crawl.fight ? 'deal with the foes first' : inVehicle(ctx, w);
}

/** Loots the cache where the crew stands. */
export function lootCache(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = ready(ctx, w);
  if (why) return why;
  const h = here(ctx, w);
  // A cache, or a safe a hacker unlocked (net/apply.ts).
  const cache = liveAt(h, h.crawl.at).find(
    (f) =>
      f.kind === 'cache' ||
      (f.kind === 'safe' && unlockedDevice(w, h.site.id, featureKey(h.crawl.level, f))),
  );
  if (cache?.kind !== 'cache' && cache?.kind !== 'safe') return 'there’s nothing to loot here';
  h.state.done.push(featureKey(h.crawl.level, cache));
  takeLoot(ctx, w, rng, cache.loot);
  findJobItems(ctx, w, h.site.id);
  return null;
}

type Lockwork =
  | { kind: 'safe'; key: string; difficulty: number; loot: CrawlLoot }
  | { kind: 'door'; key: string; difficulty: number };

/** The safe where the crew stands, or else the locked door ahead. */
function lockHere(h: Here): Lockwork | null {
  const safe = liveAt(h, h.crawl.at).find((f) => f.kind === 'safe');
  if (safe?.kind === 'safe')
    return {
      kind: 'safe',
      key: featureKey(h.crawl.level, safe),
      difficulty: safe.difficulty,
      loot: safe.loot,
    };
  const { at, facing } = h.crawl;
  const key = lockKey(h.crawl.level, at, facing);
  if (!h.map.locked(at, facing) || h.state.unlocked.includes(key)) return null;
  const lock = h.level.locks.find((l) => lockKey(h.crawl.level, l.at, l.side) === key);
  // Generated and checked levels list every locked door.
  return { kind: 'door', key, difficulty: (lock as { difficulty: number }).difficulty };
}

const has = (o: Operator, id: string) => o.inventory.some((i) => i.kind === 'gear' && i.id === id);

export type Check = { o: Operator; skill: number | null; mod: number };
const score = (c: Check) => (c.skill ?? -1) + c.mod;
/** The best of some checks, or null if there are none. */
export const bestOf = (cs: readonly Check[]): Check | null => {
  const top = Math.max(...cs.map(score));
  return cs.find((c) => score(c) === top) ?? null;
};

/** The crew's best check of a skill and attribute, among those carrying the tool (if any). */
export function bestCheck(
  ctx: WastesContext,
  w: WastesWorld,
  skill: string,
  attr: Attribute,
  tool: string | null,
): Check | null {
  // Arcane Skill: +1, and no tools needed (6.3.1.1).
  return bestOf(
    walkers(w)
      .filter(
        (o) =>
          tool === null || has(o, tool) || artSkillBonus(ctx.data, o, skill, ctx.rules.mods) > 0,
      )
      .map((o) => ({
        o,
        skill: o.skills[skill] ?? null,
        mod:
          operatorSheet(ctx.data, ctx.rules, o).modifiers[attr] +
          artSkillBonus(ctx.data, o, skill, ctx.rules.mods),
      })),
  );
}

/**
 * Works the lock on the safe here or the door ahead, a try taking 10 minutes: picking it with
 * Dex/Sneak and lockpicks or Int/Fix and a tool kit (whichever's better), or forcing it with
 * Str/Exert, which makes noise and brings a wandering-foe check of its own.
 */
export function workLock(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  how: 'pick' | 'force',
): string | null {
  const why = ready(ctx, w);
  if (why) return why;
  const h = here(ctx, w);
  const lock = lockHere(h);
  if (!lock) return 'there’s no lock here';
  const tries =
    how === 'force'
      ? [bestCheck(ctx, w, 'exert', 'str', null)]
      : [
          bestCheck(ctx, w, 'sneak', 'dex', 'lockpicks'),
          bestCheck(ctx, w, 'fix', 'int', 'kit-basic-tools'),
        ];
  const best = bestOf(tries.filter((t) => t !== null));
  if (!best) return 'picking a lock takes lockpicks or a tool kit';
  const opened = cwnSkillCheck(rng, best.skill, best.mod, lock.difficulty).success;
  addLog(
    w,
    `${best.o.name} ${how === 'force' ? 'tries to force' : 'works at'} the ${lock.kind}${opened ? ', and it opens' : ', without luck'}.`,
  );
  if (opened && lock.kind === 'door') h.state.unlocked.push(lock.key);
  if (opened && lock.kind === 'safe') {
    h.state.done.push(lock.key);
    takeLoot(ctx, w, rng, lock.loot);
    findJobItems(ctx, w, h.site.id);
  }
  if (!opened && w.crawl?.raid) raiseAlert(ctx, w, 'Metal scrapes on metal.');
  if (how === 'force') wanderCheck(ctx, w, rng);
  spend(ctx, w, rng, ctx.crawl.rules.lockMinutes);
  return null;
}

/** Disarms the spotted trap ahead with Int/Fix; a failure sets it off on the one trying. */
export function disarmTrap(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = ready(ctx, w);
  if (why) return why;
  const h = here(ctx, w);
  const trap = liveAt(h, ahead(h.crawl.at, h.crawl.facing)).find((f) => f.kind === 'trap');
  const key = trap ? featureKey(h.crawl.level, trap) : '';
  if (trap?.kind !== 'trap' || !h.state.spotted.includes(key))
    return 'there’s no spotted trap ahead';
  const kind = ctx.crawl.traps.find((t) => t.id === trap.trap) as CrawlTrap;
  const best = bestCheck(ctx, w, 'fix', 'int', null) as Check;
  h.state.done.push(key);
  if (cwnSkillCheck(rng, best.skill, best.mod, kind.disarm).success) {
    addLog(w, `${best.o.name} disarms the ${kind.name.toLowerCase()}.`);
  } else {
    springTrap(ctx, w, rng, kind, best.o.id);
  }
  if (w.crawl) spend(ctx, w, rng, ctx.crawl.rules.lockMinutes);
  return null;
}
