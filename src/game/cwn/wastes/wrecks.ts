// Roadside wrecks (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Fuel): some open hexes of
// each map hold a wreck, placed from the game's stock seed. The crew can siphon each one once.
import type { Away, WastesContent, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { roll, rollDie } from '../../../rules/dice.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import { createRng, type Rng } from '../../../rules/rng.ts';
import { meet, pickEncounter } from './meetings.ts';
import { fuelSpace, storeFuel } from './fuel.ts';
import { footFuelMost } from './leave.ts';
import { viewOf } from './map.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** Placed wrecks by content, then by stock seed and map, since placing rolls every hex. */
const placed = new WeakMap<WastesContent, Map<string, ReadonlySet<string>>>();

/** Every wreck on a map, siphoned or not: hex keys. Sites never hold one. Cached; never mutate. */
export function wrecksOn(
  content: WastesContent,
  w: WastesWorld,
  mapId: string,
): ReadonlySet<string> {
  const byMap = placed.get(content) ?? new Map<string, ReadonlySet<string>>();
  placed.set(content, byMap);
  const key = `${w.stockSeed}:${mapId}`;
  const hit = byMap.get(key);
  if (hit) return hit;
  const out = placeWrecks(content, w.stockSeed, mapId);
  byMap.set(key, out);
  return out;
}

/** Each hex rolls from its own seed, so editing one hex of a map moves no wreck but its own. */
function placeWrecks(content: WastesContent, stockSeed: number, mapId: string): Set<string> {
  const view = viewOf(content, mapId);
  const odds = content.wrecks.odds;
  const out = new Set<string>();
  for (let row = 0; row < view.height; row++) {
    for (let col = 0; col < view.width; col++) {
      const h = { col, row };
      if (!view.passable(h) || view.site(h)) continue;
      const key = hexKey(h);
      const rng = createRng(`${stockSeed}:wreck:${mapId}:${key}`);
      if (rollDie(rng, odds[view.danger(h)]) === 1) out.add(key);
    }
  }
  return out;
}

/** The map's wrecks not yet siphoned. */
export function unspentWrecks(content: WastesContent, w: WastesWorld, mapId = w.map): Set<string> {
  const spent = new Set(w.siphoned[mapId] ?? []);
  return new Set([...wrecksOn(content, w, mapId)].filter((k) => !spent.has(k)));
}

/** Fuel a party on foot can still carry. */
const partyRoom = (ctx: WastesContext, w: WastesWorld, away: Away): number =>
  Math.max(0, footFuelMost(ctx, w) - away.fuel);

/** Whether the tank or the jerrycans, or a party on foot, have room for any fuel. */
export function roomForFuel(ctx: WastesContext, w: WastesWorld): boolean {
  if (w.away) return partyRoom(ctx, w, w.away) > 1e-9;
  const room = fuelSpace(ctx, w);
  return room.fuel + room.spare > 1e-9;
}

/** Whether a wreck waits to be siphoned at a hex of the rig's map. */
export function wreckAt(ctx: WastesContext, w: WastesWorld, h: Hex = w.position): boolean {
  return unspentWrecks(ctx.content, w).has(hexKey(h));
}

/** Siphons the wreck here into the jerrycans, or the party's cans on foot; noise may bring foes. */
export function siphonWreck(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const stop = busy(w);
  if (stop) return stop;
  if (!wreckAt(ctx, w)) return 'there’s no wreck to siphon here';
  if (!roomForFuel(ctx, w)) return 'no room for more fuel';
  w.siphoned[w.map] = [...(w.siphoned[w.map] ?? []), hexKey(w.position)];
  const rules = ctx.content.wrecks;
  const fuel = Math.max(0, roll(rng, rules.fuel).total);
  const { away } = w;
  if (away) {
    const found = Math.min(fuel, partyRoom(ctx, w, away));
    away.fuel += found;
    addLog(w, `The party siphons ${found} fuel from the wreck.`);
  } else addLog(w, `The crew siphons ${storeFuel(ctx, w, fuel, 'spare')} fuel from the wreck.`);
  if (rollDie(rng, rules.encounterOdds) === 1) meet(ctx, w, pickEncounter(ctx, w, rng), false, rng);
  return null;
}
