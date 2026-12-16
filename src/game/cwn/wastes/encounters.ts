// Encounters in the Chrome Wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Encounters): a check on entering a hex, a reaction roll (CWN 5.1.0), and the fight with what
// it leaves behind.
import type {
  Machine,
  Npc,
  WastesEncounter,
  WastesRoadLine,
  WastesWorld,
  Creature,
  VehicleSize,
} from '../../../data/schemas/cwn/index.ts';
import { cwnReaction } from '../../../rules/cwn/core.ts';
import { encounterCheck, siphonUnits, weightedPick } from '../../../rules/cwn/wastes.ts';
import { roll, rollDie } from '../../../rules/dice.ts';
import type { Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { startBattle } from '../combat/round.ts';
import type { Battle } from '../combat/types.ts';
import { operatorSheet } from '../sheet.ts';
import { vehicleStats } from '../vehicles.ts';
import { bringBackCrew } from './aftermath.ts';
import { freeCaptive, heldBy } from './captives.ts';
import { bringBackPassengers } from './parting.ts';
import { syncJobs } from '../jobs/progress.ts';
import { viewOf } from './map.ts';
import { storeFuel } from './fuel.ts';
import { encounterKey, noteBeaten, noteMet } from './known-foes.ts';
import { crewSide, footFoes, passengerSide, riders } from './road-fight.ts';
import { addLog, type WastesContext } from './world.ts';

const tableOf = (ctx: WastesContext, w: WastesWorld) => viewOf(ctx.content, w.map).map.encounters;

/** The encounter check for a hex: -1 for none, else the table line met. */
export function rollEncounter(ctx: WastesContext, w: WastesWorld, h: Hex, rng: Rng): number {
  const view = viewOf(ctx.content, w.map);
  if (!encounterCheck(rng, view.map.encounterOdds[view.danger(h)])) return -1;
  return pickEncounter(ctx, w, rng);
}

/** A line of the map's table, by weight. */
export function pickEncounter(ctx: WastesContext, w: WastesWorld, rng: Rng): number {
  // Mage foes and the like walk the wastes only in games with magic on.
  return weightedPick(
    rng,
    tableOf(ctx, w).map((e) => (e.magic && !w.magic ? 0 : e.weight)),
  );
}

export function foeName(ctx: WastesContext, e: Pick<WastesEncounter, 'kind' | 'id'>): string {
  if (e.kind === 'creature')
    return (ctx.content.creatures.find((c) => c.id === e.id) as Creature).name;
  return e.kind === 'npc'
    ? (ctx.data.npcs.find((n) => n.id === e.id) as Npc).name
    : (ctx.content.machines.find((m) => m.id === e.id) as Machine).name;
}

/** Machines and mindless creatures never parley: no reaction roll. */
function mindless(ctx: WastesContext, e: WastesEncounter): boolean {
  if (e.kind === 'machine') return true;
  return e.kind === 'creature' && ctx.content.creatures.some((c) => c.id === e.id && c.mindless);
}

/** Meets a table line: how many, and whether they mean harm (machines and ambushers do). */
export function meet(
  ctx: WastesContext,
  w: WastesWorld,
  entry: number,
  scouted: boolean,
  rng: Rng,
  ambush?: 'spotted' | 'surprised',
): void {
  const e = tableOf(ctx, w)[entry] as WastesEncounter;
  const count = typeof e.count === 'number' ? e.count : Math.max(1, roll(rng, e.count).total);
  const cha = Math.max(...w.crew.map((o) => operatorSheet(ctx.data, ctx.rules, o).modifiers.cha));
  const reaction = ambush || mindless(ctx, e) ? null : cwnReaction(rng, cha).reaction;
  const hostile = reaction === null || reaction === 'violent' || reaction === 'hostile';
  w.encounter = { entry, count, hostile, scouted, caught: false, ...(ambush && { ambush }) };
  noteMet(w, [encounterKey(e)]);
  const name = `${count} × ${foeName(ctx, e)}`;
  if (ambush)
    addLog(
      w,
      ambush === 'spotted'
        ? `The crew spots ${name} creeping up on the camp.`
        : `${name} hit the camp in the night.`,
    );
  else
    addLog(
      w,
      `${name}${scouted ? ', seen coming,' : ''} ${hostile ? 'move to attack' : `watch the rig pass (${reaction})`}.`,
    );
}

/** Drives on past foes who don't mean harm. */
export function passBy(w: WastesWorld): string | null {
  if (!w.encounter) return 'there is no one here';
  if (w.encounter.hostile) return 'they won’t let the rig pass';
  w.encounter = null;
  addLog(w, 'The rig drives on.');
  return null;
}

/**
 * The fight with the waiting encounter, at far range if a scout saw them coming, close otherwise.
 * The crew can ride in a working rig (vendor/cwn-srd/ 2.4.8) and yields initiative when
 * choosing to attack foes on foot from the rig (Sam's call, changes 2.4.2).
 */
export function beginFight(ctx: WastesContext, w: WastesWorld, rng: Rng, fromRig = false): Battle {
  const enc = w.encounter;
  if (!enc) throw new Error('no encounter');
  const band = enc.scouted ? 'far' : 'close';
  const e = tableOf(ctx, w)[enc.entry] as WastesEncounter;
  const foes = e.ride ? riders(ctx, e, e.ride, enc.count, band) : footFoes(ctx, e, enc.count, band);
  // 2.4.2.2 (Sam's call, Camp): foes who hit the camp unseen find the crew in the rig, if it runs.
  const surprised = enc.ambush === 'surprised';
  const mounted = w.rig.hp > 0 && (Boolean(e.ride) || fromRig || surprised);
  const b = startBattle(
    rng,
    [...crewSide(ctx, w, band, mounted), ...passengerSide(ctx, w, band, mounted), ...foes],
    mounted && !e.ride && !surprised ? 'enemy' : undefined,
    surprised ? 'party' : undefined,
  );
  b.access = { ...w.access };
  return b;
}

/** Sam's call (Salvage): each foe vehicle wrecked has a 1 in N chance of a special component. */
function salvage(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  const wrecks = b.combatants.filter(
    (x) => x.side === 'enemy' && x.kind === 'vehicle' && x.status === 'destroyed',
  );
  const found = wrecks.filter(() => rollDie(rng, ctx.content.salvage.componentOdds) === 1).length;
  if (found === 0) return;
  w.stash.components += found;
  addLog(w, `The crew strips ${found} special component${found > 1 ? 's' : ''} from the wrecks.`);
}

/** What beaten foes leave: each one's bullets, scrap, and fuel (the line's loot dice). */
export function spoils(
  ctx: WastesContext,
  w: WastesWorld,
  b: Battle,
  e: WastesEncounter,
  rng: Rng,
  /** A boss's other guards, whose own dice they leave. */
  also: readonly WastesEncounter[] = [],
): void {
  const fallen = b.combatants.filter(
    (x) => x.side === 'enemy' && x.kind !== 'vehicle' && x.status !== 'fled' && x.status !== 'up',
  );
  // A foe's id is its kind's and a number (footFoes).
  const others = also.map((g) => ({
    e: g,
    beaten: fallen.filter((x) => x.id.replace(/-\d+$/, '') === g.id).length,
  }));
  const beaten = others.reduce((n, o) => n - o.beaten, fallen.length);
  // Sam's call (docs/rules-adaptation.md, Road fights): even if all riders flee,
  // a road victory recovers one share of supplies.
  const shares = e.ride ? Math.max(1, beaten) : beaten;
  const hauls = [{ e, beaten: shares }, ...others].map((g) => haul(ctx, w, g.e, g.beaten, rng));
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

/** What beaten foes leave, into the stash and the rig's spare fuel. */
export function haul(
  ctx: WastesContext,
  w: WastesWorld,
  e: WastesEncounter,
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
  w.stash.bullets += bullets;
  w.stash.scrap += scrap;
  return { bullets, scrap, fuel: storeFuel(ctx, w, fuel, 'spare') };
}

/**
 * Brings a finished fight back to the world (aftermath.ts). Beaten foes leave bullets, scrap,
 * and fuel, and free whoever they held. A beaten crew ends the game.
 */
export function endFight(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  const e = tableOf(ctx, w)[
    (w.encounter as NonNullable<WastesWorld['encounter']>).entry
  ] as WastesRoadLine;
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  if (b.winner === 'party' && !b.escaped && !w.over) {
    noteBeaten(w, [encounterKey(e)]);
    spoils(ctx, w, b, e, rng);
    salvage(ctx, w, b, rng);
    const held = heldBy(ctx, w, e);
    if (held) freeCaptive(ctx, w, held);
    // The fight may have been on their doorstep.
    syncJobs(ctx, w, rng);
  }
  w.encounter = null;
  if (!w.over && b.winner === 'enemy' && !b.escaped) {
    w.over = true;
    addLog(w, 'The crew is lost in the wastes.');
  }
}
