// Leaving the rig parked and getting back in (docs/rules-adaptation.md, Chrome Wastes: Leaving the
// rig): who goes on foot, and the bullets and fuel they take.
import type { Away, FleetVehicle, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { syncJobs } from '../jobs/progress.ts';
import { partWithFreed } from './captives.ts';
import { footFuelMost } from './fuel.ts';
import { brokenDownOf, seatsWith } from './chassis.ts';
import { addRide, brokenText, seat, theVehicle, unseat } from './fleet.ts';
import { guardsOf, needsRig, party } from './party.ts';
import { driveScore } from './party-side.ts';
import { operatorCombatant } from '../combat/setup.ts';
import { busy, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export interface Leaving {
  /** The operators and guards who stay with the rig, by id; everyone else goes. */
  stay: readonly string[];
  /** Bullets the party takes; an even share for each who goes if not given. */
  bullets?: number;
  /** Fuel it takes from the jerrycans; none if not given. */
  fuel?: number;
  /** The kept vehicle it goes in, by uid (Kept vehicles); on foot if not given. */
  vehicle?: string | null;
}

/** An even share of the bullets for each who goes. */
export function evenShare(w: WastesWorld, stay: readonly string[]): number {
  const going = w.crew.filter((o) => !stay.includes(o.id)).length;
  return Math.floor((w.stash.bullets * going) / w.crew.length);
}

/** How many a kept vehicle seats with everyone but these gone out in it. */
export const partySeats = (
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  stay: readonly string[],
): number =>
  seatsWith(
    ctx,
    w,
    uid,
    w.crew.map((o) => o.id).filter((id) => !stay.includes(id)),
  );

/** Why the crew can't leave the rig this way now, or null. */
export function leaveProblem(
  ctx: WastesContext,
  w: WastesWorld,
  { stay, bullets = 0, fuel = 0, vehicle = null }: Leaving,
): string | null {
  const why = busy(w);
  if (why) return why;
  if (w.away) return 'the rig is already parked';
  if (stay.some((id) => ![...w.crew, ...guardsOf(w)].some((x) => x.id === id)))
    return 'no such operator';
  if (w.crew.every((o) => stay.includes(o.id))) return 'someone has to go';
  if (!Number.isInteger(bullets) || bullets < 0 || bullets > w.stash.bullets)
    return `take from 0 to ${w.stash.bullets} bullets`;
  const v = vehicle === null ? null : w.fleet.find((x) => x.uid === vehicle);
  if (v === undefined) return 'there’s no such vehicle';
  if (v?.hp === 0) return `${theVehicle(ctx, v)} is disabled: a garage repairs it`;
  if (v && brokenDownOf(v)) return brokenText(ctx, v);
  const goers = [...w.crew, ...guardsOf(w)].filter((x) => !stay.includes(x.id)).length;
  const seats = v && partySeats(ctx, w, v.uid, stay);
  if (v && goers > (seats as number)) return `${theVehicle(ctx, v)} seats ${seats}`;
  const most = v ? w.rig.spare : Math.min(w.rig.spare, footFuelMost(ctx, w, stay));
  return fuel >= 0 && fuel <= most ? null : `take from 0 to ${most} fuel`;
}

/** Parks the rig where it stands: those staying keep it, and the rest go on foot. */
export function leaveRig(ctx: WastesContext, w: WastesWorld, leaving: Leaving): string | null {
  const why = leaveProblem(ctx, w, leaving);
  if (why) return why;
  const { stay, bullets = evenShare(w, stay), fuel = 0, vehicle = null } = leaving;
  // Someone waiting on a seat can't wait with no one to put off.
  partWithFreed(ctx, w);
  const { stash } = w;
  const going = (id: string | null | undefined) =>
    w.crew.some((o) => o.id === id && !stay.includes(o.id));
  const away: Away = {
    rigAt: { ...w.position },
    stayed: w.crew.filter((o) => stay.includes(o.id)).map((o) => o.id),
    bullets,
    fuel,
    // Linked items and the files on a deck go where their owner goes.
    finds: {
      scrap: 0,
      components: 0,
      supplies: 0,
      remoteLinks: 0,
      paydata: stash.paydata.filter((d) => going(d.holder)),
      cargo: [],
      implants: [],
      magic: stash.magic.filter((m) => going(m.linked)),
      grimoires: [],
      parts: [],
    },
    nights: 0,
    lostRest: false,
    rigEncounter: null,
    beaten: false,
    lastNight: null,
    trouble: null,
    newsRead: 0,
    ride: null,
    vehicle,
  };
  stash.bullets -= bullets;
  stash.paydata = stash.paydata.filter((d) => !going(d.holder));
  stash.magic = stash.magic.filter((m) => !going(m.linked));
  w.rig.spare -= fuel;
  w.away = away;
  // Those who go give up their seats in the kept vehicles left with the rig.
  for (const o of w.crew.filter((x) => going(x.id))) leaveSeats(w, o.id, vehicle);
  w.passengers = w.passengers.map((p) =>
    p.kind === 'guard' ? { ...p, post: stay.includes(p.id) ? 'rig' : 'party' } : p,
  );
  const names = (stays: boolean) =>
    [...w.crew, ...guardsOf(w)]
      .filter((o) => stay.includes(o.id) === stays)
      .map((o) => o.name)
      .join(', ');
  if (vehicle) boardParty(ctx, w, vehicle);
  const at = siteHere(ctx, w)?.name ?? hexKey(w.position);
  const how = vehicle ? `In ${theVehicle(ctx, { model: rideModel(w, vehicle) })}` : 'On foot';
  addLog(
    w,
    `The rig is parked at ${at} with ${names(true) || 'no one in it'}. ${how} with ${bullets} bullets: ${names(false)}.`,
  );
  return null;
}

/** Takes an operator out of every kept vehicle's seats but one's; one who drove leaves it towed. */
function leaveSeats(w: WastesWorld, id: string, keep: string | null): void {
  const kept = w.fleet.find((v) => v.uid === keep);
  unseat(w, id);
  if (kept) w.fleet = w.fleet.map((v) => (v.uid === keep ? kept : v));
}

const rideModel = (w: WastesWorld, uid: string): string =>
  (w.fleet.find((v) => v.uid === uid) as FleetVehicle).model;

/** The party's operators take the vehicle's seats: its driver if going, else the best driver. */
function boardParty(ctx: WastesContext, w: WastesWorld, uid: string): void {
  const v = w.fleet.find((x) => x.uid === uid) as FleetVehicle;
  const ops = party(w);
  const score = (o: Operator) => driveScore(operatorCombatant(ctx.data, ctx.rules, o, 'close'));
  const best = [...ops].sort((a, z) => score(z) - score(a));
  const driver = ops.find((o) => o.id === v.driver) ?? (best[0] as Operator);
  seat(
    w,
    uid,
    driver.id,
    ops.filter((o) => o !== driver).map((o) => o.id),
  );
}

/** Why the party can't get back in the rig now, or null. */
export function rejoinProblem(w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  if (!w.away) return 'the crew is with the rig';
  return hexKey(w.away.rigAt) === hexKey(w.position) ? null : needsRig(w);
}

/** The party gets back in the rig on its hex, with everything it carried. */
export function rejoinRig(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = rejoinProblem(w);
  if (why) return why;
  const { bullets, fuel, finds, ride } = w.away as Away;
  const { stash } = w;
  w.away = null;
  w.rig.spare += fuel;
  w.stash = {
    ...stash,
    bullets: stash.bullets + bullets,
    scrap: stash.scrap + finds.scrap,
    components: stash.components + finds.components,
    supplies: stash.supplies + finds.supplies,
    remoteLinks: stash.remoteLinks + finds.remoteLinks,
    paydata: [...stash.paydata, ...finds.paydata],
    cargo: [...stash.cargo, ...finds.cargo],
    implants: [...stash.implants, ...finds.implants],
    magic: [...stash.magic, ...finds.magic],
    grimoires: [...stash.grimoires, ...finds.grimoires],
    parts: [...stash.parts, ...finds.parts],
  };
  if (ride) addRide(w, ride);
  addLog(w, 'The party is back at the rig.');
  syncJobs(ctx, w, rng);
  return null;
}
