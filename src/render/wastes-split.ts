// A split Chrome Wastes crew in words (docs/rules-adaptation.md, Chrome Wastes: Leaving the rig):
// what leaving the rig offers and costs, where it is parked, who is where, and its last night. Pure.
import type { RigNight, WastesRoadLine, WastesWorld } from '../data/schemas/cwn/index.ts';
import { brokenDownOf } from '../game/cwn/wastes/chassis.ts';
import { fleetName, fleetTank, theVehicle } from '../game/cwn/wastes/fleet.ts';
import { footFuelMost, tenthDown } from '../game/cwn/wastes/fuel.ts';
import { foesText } from '../game/cwn/wastes/groups.ts';
import {
  evenShare,
  leaveProblem,
  partySeats,
  rejoinProblem,
  type Leaving,
} from '../game/cwn/wastes/leave.ts';
import { route, viewOf } from '../game/cwn/wastes/map.ts';
import { paceOf } from '../game/cwn/wastes/pace.ts';
import {
  guardsOf,
  onFoot,
  party,
  rigCrew,
  rigHex,
  rigManned,
  ridesWithRig,
} from '../game/cwn/wastes/party.ts';
import { statLine } from '../game/cwn/wastes/passengers.ts';
import { siteAt } from '../game/cwn/wastes/sites.ts';
import { fittedTank, rigStats, type WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey, type Hex } from '../rules/hex.ts';

/** Tenths are enough to read fuel by. */
export const tenths = (n: number): string => `${Math.round(n * 10) / 10}`;

export { tenthDown };

export interface LeaveView {
  /** Why the crew can't leave this way, or null. */
  problem: string | null;
  going: string[];
  staying: string[];
  /** Bullets to take: an even share for each who goes, and the most there are. */
  bullets: { share: number; most: number };
  /** The most fuel there is to take from the jerrycans, in tenths. */
  fuel: number;
  /** The kept vehicles the party may go in: running ones with the rig. */
  vehicles: { uid: string; name: string }[];
  notes: string[];
}

/** 1 in how many nights foes come where the rig is, or null where none do. */
function nightOdds(ctx: WastesContext, w: WastesWorld, at: Hex): number | null {
  if (siteAt(ctx, w, at)) return null;
  const view = viewOf(ctx.content, w.map);
  return view.map.encounterOdds[view.danger(at)];
}

/** What leaving the rig here would mean, for a choice of who stays and what the party takes. */
export function leaveView(ctx: WastesContext, w: WastesWorld, leaving: Leaving): LeaveView {
  const names = (stays: boolean) =>
    [...w.crew, ...guardsOf(w)]
      .filter((o) => leaving.stay.includes(o.id) === stays)
      .map((o) => o.name);
  const staying = names(true);
  const waiting = w.passengers.filter((p) => p.kind !== 'guard').map((p) => p.name);
  const { roadSteps, offroadSteps, footSteps, stepsPerDay } = ctx.content.travel;
  const odds = nightOdds(ctx, w, w.position);
  const { spare, tank, bullets, scrap } = ctx.content.thieves;
  const crewStays = w.crew.some((o) => leaving.stay.includes(o.id));
  const car = w.fleet.find((v) => v.uid === leaving.vehicle);
  const risk = crewStays
    ? 'and those who stay must fight them.'
    : staying.length > 0
      ? `and the guards fight them on their own: if they lose, thieves take ${ctx.content.thievesGuarded}% of what they would from an empty rig.`
      : `and with no one in it thieves take ${spare}% of the spare fuel, ${tank}% of the tank, ${bullets}% of the bullets, and ${scrap}% of the scrap. They never take the rig.`;
  return {
    problem: leaveProblem(ctx, w, leaving),
    going: names(false),
    staying,
    bullets: { share: evenShare(w, leaving.stay), most: w.stash.bullets },
    fuel: tenthDown(car ? w.rig.spare : Math.min(w.rig.spare, footFuelMost(ctx, w, leaving.stay))),
    vehicles: w.fleet
      .filter((v) => v.hp > 0 && !brokenDownOf(v))
      .map((v) => ({ uid: v.uid, name: fleetName(ctx, v) })),
    notes: [
      ...(car
        ? [
            `In ${theVehicle(ctx, car)} the party covers ${Math.floor(stepsPerDay / roadSteps)} highway hexes a day or ${Math.floor(stepsPerDay / offroadSteps)} others, on its tank (${tenthDown(car.fuel)}/${fleetTank(ctx, w, car)}), then the fuel it takes, and fights from it and sleeps in it.`,
            `${fleetName(ctx, car)} seats ${partySeats(ctx, w, car.uid, leaving.stay)}, and if the party is beaten it is lost.`,
          ]
        : [
            `On foot a hex takes ${footSteps} eighths of a day, ${Math.floor(stepsPerDay / footSteps)} hexes a day, and burns no fuel.`,
            'A party on foot fights on foot, and rests only in a settlement or at a gate.',
          ]),
      odds === null
        ? 'The rig is safe parked here.'
        : `Foes come at the rig 1 night in ${odds} here, ${risk}`,
      ...(waiting.length > 0 ? [`${waiting.join(', ')} will wait with the rig.`] : []),
    ],
  };
}

export interface ParkedRig {
  at: Hex;
  /** "Saltlick (4,7)", or only the hex. */
  where: string;
  /** Hexes and days' walk from the party, or null with no way there. */
  walk: { hexes: number; days: number } | null;
  hp: number;
  maxHp: number;
  fuel: number;
  tank: number;
  spare: number;
  nights: number;
  /** 1 in how many nights foes come at it, or null where none do. */
  odds: number | null;
  /** Why the party can't get back in now, or null. */
  problem: string | null;
}

/** The parked rig, or null while the crew is with it. */
export function parkedRig(ctx: WastesContext, w: WastesWorld): ParkedRig | null {
  if (!w.away) return null;
  const at = rigHex(w);
  const pace = paceOf(ctx, w);
  const way = route(viewOf(ctx.content, w.map), w.position, at, pace);
  const name = siteAt(ctx, w, at)?.name;
  return {
    at,
    where: name ? `${name} (${hexKey(at)})` : hexKey(at),
    walk: way && {
      hexes: way.length,
      days: (way.length * pace.footSteps) / pace.stepsPerDay,
    },
    hp: w.rig.hp,
    maxHp: rigStats(ctx, w).hp,
    fuel: w.rig.fuel,
    tank: fittedTank(ctx, w),
    spare: w.rig.spare,
    nights: w.away.nights,
    odds: nightOdds(ctx, w, at),
    problem: rejoinProblem(w),
  };
}

export interface GroupView {
  id: 'party' | 'rig';
  /** Operators, the guards with them and, at the rig, passengers. */
  people: { id: string; name: string; hp: number; maxHp: number | null; guard: boolean }[];
  bullets: number;
  scrap: number;
  fuel: number;
  /** Whether the player acts with this group now. */
  playing: boolean;
}

/** Who is where and what each group has, or none while the crew is together. */
export function groupsView(ctx: WastesContext, w: WastesWorld): GroupView[] {
  const { away } = w;
  if (!away) return [];
  const line = (o: WastesWorld['crew'][number]) => ({
    id: o.id,
    name: o.name,
    hp: o.hp,
    maxHp: o.maxHp,
    guard: false,
  });
  const riders = (atRig: boolean) =>
    w.passengers
      .filter((p) => ridesWithRig(w, p) === atRig)
      .map((p) => {
        const guard = p.kind === 'guard';
        return {
          id: p.id,
          name: p.name,
          hp: p.hp,
          maxHp: guard ? statLine(ctx, p).hp : null,
          guard,
        };
      });
  return [
    {
      id: 'party',
      people: [...party(w).map(line), ...riders(false)],
      bullets: away.bullets,
      scrap: away.finds.scrap,
      fuel: away.fuel,
      playing: onFoot(w),
    },
    {
      id: 'rig',
      people: [...rigCrew(w).map(line), ...riders(true)],
      bullets: w.stash.bullets,
      scrap: w.stash.scrap,
      fuel: w.rig.fuel + w.rig.spare,
      playing: !onFoot(w),
    },
  ];
}

/** How the guards who were alone at the rig fared: ", and the guards beat them. Dead: Ash Vega." */
function guardsText({ result, fell, ran }: NonNullable<RigNight['guards']>): string {
  const how = {
    won: 'and the guards beat them',
    lost: 'and beat the guards',
    stalled: 'and gave up on it',
  }[result];
  return [
    `, ${how}.`,
    ...(fell.length > 0 ? [`Dead: ${fell.join(', ')}.`] : []),
    ...(ran.length > 0 ? [`Ran: ${ran.join(', ')}.`] : []),
  ].join(' ');
}

/** What happened at the parked rig overnight, or null before its first night. */
export function rigNightText(ctx: WastesContext, w: WastesWorld): string | null {
  const last = w.away?.lastNight;
  if (!last) return null;
  const taken = `Thieves took ${tenths(last.fuel)} fuel, ${last.bullets} bullets, and ${last.scrap} scrap from the rig.`;
  const robbed = last.event === 'robbed';
  if (last.entry === null && robbed) return taken;
  if (last.entry === null)
    return w.away?.lostRest && rigManned(w)
      ? 'Nothing came at the rig, but no one there rested.'
      : 'A quiet night at the rig.';
  const foe = viewOf(ctx.content, w.map).map.encounters[last.entry] as WastesRoadLine;
  const came = `${foesText(ctx, foe, last.came)} came at the rig in the night`;
  return `${came}${last.guards ? guardsText(last.guards) : '.'}${robbed ? ` ${taken}` : ''}`;
}
