// Raid fights: waves and runner, losses, and the camp's fall (rules-adaptation.md, Camp alert).
import type { Ride, Vehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { FULL_ALERT, fuelPerHex, rideHp, roused, waves } from '../../../rules/cwn/raids.ts';
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isUp } from '../combat/harm.ts';
import type { Battle } from '../combat/types.ts';
import type { BattlePlan } from '../combat/waves.ts';
import { campName, rideName, rideWord } from '../wastes/hideouts.ts';
import { footFoes } from '../wastes/road-fight.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { takeLoot } from './act.ts';
import { award } from './ladder.ts';
import type { Crawl } from './levels.ts';
import { ALERT_WORDS, noteHideout, raidHere, sound, type Raid } from './raid.ts';

type Fight = NonNullable<Crawl['fight']>;

/** Full alert: every defender left, in waves, one of the first making for the vehicle. */
export function alarmPlan(ctx: WastesContext, w: WastesWorld): BattlePlan {
  const { raid, hideout } = raidHere(ctx, w);
  const r = ctx.content.raids;
  let from = 0;
  const built = waves(raid.pool, r.waves.size, r.waves.every).map(({ round, count }) => {
    const combatants = footFoes(ctx, hideout.foes, count, 'close', from);
    from += count;
    return { round, combatants };
  });
  const runner = (built[0]?.combatants ?? []).find((c) => !c.spirit);
  if (raid.runnerAt === null || raid.ride || !runner) return { waves: built };
  const vehicle = rideName(ctx, { model: hideout.vehicle }).toLowerCase();
  return { waves: built, runner: { id: runner.id, round: raid.runnerAt, vehicle } };
}

/** A fight's cost to the camp: defenders down or fled, the runner's vehicle, an ally's flight. */
export function countLosses(w: WastesWorld, raid: Raid, b: Battle): void {
  const gone = b.combatants.filter(
    (c) => c.side === 'enemy' && c.kind !== 'vehicle' && !c.spirit && !c.fixed && !isUp(c),
  ).length;
  raid.pool = Math.max(0, raid.pool - gone);
  const ran = b.runner?.away === true;
  if (ran) raid.runnerAt = null;
  noteHideout(w, raid, ran ? { ran } : {});
  if (
    raid.alert < FULL_ALERT &&
    b.combatants.some((c) => c.side === 'party' && c.status === 'fled')
  ) {
    raid.alert = roused(raid.alert);
    addLog(w, `Someone ran, and the noise carries. The camp is ${ALERT_WORDS[raid.alert]}.`);
  }
}

/** A stolen vehicle in bad shape (Sam's call): a few tenths of its HP, a little fuel, a fault. */
export function rollRide(ctx: WastesContext, rng: Rng, model: string): Ride {
  const v = ctx.data.vehicles.find((x) => x.id === model) as Vehicle;
  const r = ctx.content.raids;
  const { travel } = ctx.content;
  const burn = fuelPerHex(
    ctx.content.fuel.tankUnits[v.size],
    travel.roadSteps,
    travel.stepsPerDay,
    true,
  );
  return {
    model,
    hp: rideHp(v.hp, Math.max(1, roll(rng, r.rideTenths).total)),
    fuel: Math.max(1, roll(rng, r.rideHexes).total) * burn,
    fault: true,
  };
}

/**
 * A fallen camp hands over the vehicle it still has, in bad shape, and in no better than a fight
 * left it.
 */
export function handOver(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  model: string,
  hpLeft = Infinity,
): Ride {
  const ride = rollRide(ctx, rng, model);
  addLog(w, `The ${rideWord(ctx, ride)} is theirs, if it will run.`);
  return { ...ride, hp: Math.min(ride.hp, hpLeft) };
}

/** The camp falls: its loot, experience for those there, and its vehicle if it's still parked. */
export function winRaid(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const { raid, hideout } = raidHere(ctx, w);
  noteHideout(w, raid, { taken: true });
  addLog(w, `${hideout.name} is the party’s.`);
  takeLoot(ctx, w, rng, hideout.loot);
  award(ctx, w, ctx.content.raids.xp, rng, `taking ${campName(hideout)}`);
  if (raid.ride || raid.runnerAt === null) return;
  raid.ride = handOver(ctx, w, rng, hideout.vehicle);
  raid.runnerAt = null;
}

/** After a fight the party won: with no defender left the camp falls; at full alert, it comes. */
export function afterRaidWin(ctx: WastesContext, w: WastesWorld, rng: Rng, fight: Fight): void {
  const raid = (w.crawl as Crawl).raid as Raid;
  if (raid.pool === 0 && !w.hideouts[raid.hideout]?.taken) winRaid(ctx, w, rng);
  else if (raid.alert === FULL_ALERT && fight.raid?.kind !== 'alarm') sound(ctx, w);
}
