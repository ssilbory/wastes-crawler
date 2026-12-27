// What a won fight leaves (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Encounters,
// Salvage, Fuel): bullets, scrap, and fuel from the beaten, and parts and fuel from their vehicles.
import type { VehicleSize, WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { siphonUnits } from '../../../rules/cwn/wastes.ts';
import { roll, rollDie } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Battle, Combatant } from '../combat/types.ts';
import { vehicleStats } from '../vehicles.ts';
import { storeFuel } from './fuel.ts';
import { gain, pack } from './party.ts';
import { addLog, type WastesContext } from './world.ts';

/** Sam's call (Salvage): each foe vehicle wrecked has a 1 in N chance of a special component. */
export function salvage(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  const wrecks = b.combatants.filter(
    (x) => x.side === 'enemy' && x.kind === 'vehicle' && x.status === 'destroyed',
  );
  const found = wrecks.filter(() => rollDie(rng, ctx.content.salvage.componentOdds) === 1).length;
  if (found === 0) return;
  pack(w).components += found;
  addLog(w, `The crew strips ${found} special component${found > 1 ? 's' : ''} from the wrecks.`);
}

/** The foes a fight left down or dead, but for vehicles, and spirits, who carry nothing. */
export const fallenFoes = (b: Battle): Combatant[] =>
  b.combatants.filter(
    (x) =>
      x.side === 'enemy' &&
      x.kind !== 'vehicle' &&
      !x.spirit &&
      x.status !== 'fled' &&
      x.status !== 'up',
  );

type Loot = Omit<WastesEncounter, 'weight'>;

/**
 * How many shares of a line's loot so many beaten foes leave. Sam's call (Road fights): even if
 * all riders flee, a road victory recovers one share of supplies.
 */
const lootShares = (e: Loot, beaten: number): number => (e.ride ? Math.max(1, beaten) : beaten);

/** A line's beaten foes and those of the kinds with it, each kind with the shares it leaves. */
export function beatenKinds<T extends Loot>(
  b: Battle,
  e: T,
  also: readonly Loot[] = [],
): [{ e: T; beaten: number }, ...{ e: Loot; beaten: number }[]] {
  const fallen = fallenFoes(b);
  // A foe's id is its kind's and a number (footFoes).
  const others = also.map((g) => ({
    e: g,
    beaten: fallen.filter((x) => x.id.replace(/-\d+$/, '') === g.id).length,
  }));
  const own = others.reduce((n, o) => n - o.beaten, fallen.length);
  return [{ e, beaten: lootShares(e, own) }, ...others];
}

/** What beaten foes leave: each one's bullets, scrap, and fuel (the line's loot dice). */
export function spoils(
  ctx: WastesContext,
  w: WastesWorld,
  b: Battle,
  e: WastesEncounter,
  rng: Rng,
  /** A boss's other guards, or a group's followers, whose own dice they leave. */
  also: readonly Loot[] = [],
): void {
  const hauls = beatenKinds(b, e, also).map((g) => haul(ctx, w, g.e, g.beaten, rng));
  const total = (key: 'bullets' | 'scrap' | 'fuel') => hauls.reduce((n, h) => n + h[key], 0);
  const bullets = total('bullets');
  const scrap = total('scrap');
  const fuel = total('fuel') + siphonRides(ctx, w, b, e);
  addLog(
    w,
    `The crew wins${bullets + scrap + fuel > 0 ? `, and picks up ${bullets} bullets, ${scrap} scrap, and ${fuel} fuel` : ''}.`,
  );
}

/** Sam's call (Fuel): each foe vehicle left behind gives up part of its tank to the jerrycans. */
function siphonRides(ctx: WastesContext, w: WastesWorld, b: Battle, e: WastesEncounter): number {
  if (!e.ride) return 0;
  const left = b.combatants.filter(
    (x) => x.side === 'enemy' && x.kind === 'vehicle' && x.status !== 'fled',
  ).length;
  const size = vehicleStats(ctx.data, ctx.rules.vehicles, e.ride).size as VehicleSize;
  const each = siphonUnits(ctx.content.fuel.tankUnits[size], ctx.content.fuel.rideSiphonPercent);
  return storeFuel(ctx, w, left * each, 'spare');
}

/** What beaten foes leave, into the stash and the spare fuel, or what the party carries. */
export function haul(
  ctx: WastesContext,
  w: WastesWorld,
  e: Loot,
  beaten: number,
  rng: Rng,
): { bullets: number; scrap: number; fuel: number } {
  let bullets = 0;
  let scrap = 0;
  let fuel = 0;
  for (let i = 0; i < beaten; i++) {
    bullets += e.bullets ? roll(rng, e.bullets).total : 0;
    scrap += e.scrap ? roll(rng, e.scrap).total : 0;
    fuel += e.fuel ? Math.max(0, roll(rng, e.fuel).total) : 0;
  }
  gain(w, 'bullets', bullets);
  gain(w, 'scrap', scrap);
  return { bullets, scrap, fuel: storeFuel(ctx, w, fuel, 'spare') };
}
