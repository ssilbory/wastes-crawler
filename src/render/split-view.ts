// The words a split Chrome Wastes crew's screens show (docs/rules-adaptation.md, Chrome Wastes:
// Leaving the rig): what the group being played holds, who is elsewhere, the parked rig's facts, its
// last bad night, a fight there, and how play came back to it. Pure.
import type { WastesWorld } from '../data/schemas/cwn/index.ts';
import { captiveName, freedWaiting } from '../game/cwn/wastes/captives.ts';
import {
  ammo,
  elsewhere,
  guardsOf,
  needsRig,
  onFoot,
  pack,
  partyVehicle,
  present,
  presentGuards,
  partyRides,
  rigHex,
} from '../game/cwn/wastes/party.ts';
import { fleetTank, rigFleet, theVehicle } from '../game/cwn/wastes/fleet.ts';
import { tenthDown } from '../game/cwn/wastes/fuel.ts';
import { guardType } from '../game/cwn/wastes/guards.ts';
import { statLine } from '../game/cwn/wastes/passengers.ts';
import { siteAt } from '../game/cwn/wastes/sites.ts';
import { fittedTank, type WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey, type Hex } from '../rules/hex.ts';
import { sentence } from './job-view.ts';
import { dollars } from './money-text.ts';
import { groupsView, parkedRig, rigNightText, tenths, type LeaveView } from './wastes-split.ts';

const list = new Intl.ListFormat('en', { type: 'conjunction' });
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
/** The words for what there is some of, or none. */
const some = (n: number, text: string): string[] => (n > 0 ? [text] : []);

/** "Saltlick (4,7)", or only the hex. */
const placeOf = (ctx: WastesContext, w: WastesWorld, at: Hex): string => {
  const name = siteAt(ctx, w, at)?.name;
  return name ? `${name} (${hexKey(at)})` : hexKey(at);
};

/** Fuel to a tenth, never rounded up past what there is. */
const fuelText = (n: number): string => tenthDown(n).toFixed(1);

/** The fuel the group being played has, and what the figures are, for the status bars. */
function fuelChip(ctx: WastesContext, w: WastesWorld): { fuel: string; fuelTitle: string } {
  const { away } = w;
  const v = partyVehicle(w);
  if (away && onFoot(w) && v)
    return {
      fuel: `Fuel ${fuelText(v.fuel)}/${fleetTank(ctx, w, v)} + ${fuelText(away.fuel)}`,
      fuelTitle: `Fuel in ${theVehicle(ctx, v)}’s tank, and in the party’s jerrycans`,
    };
  if (away && onFoot(w))
    return {
      fuel: `Fuel ${fuelText(away.fuel)} carried`,
      fuelTitle: 'Fuel the party carries in jerrycans',
    };
  const { fuel, spare } = w.rig;
  const kept = rigFleet(w).reduce((n, x) => n + x.fuel, 0);
  const rig = `Fuel ${fuelText(fuel)}/${fittedTank(ctx, w)} + ${fuelText(spare)}`;
  // The kept vehicles' fuel goes in the title: the status bar has no room for more.
  return rigFleet(w).length > 0
    ? {
        fuel: rig,
        fuelTitle: `Fuel in the rig’s tank, and in jerrycans; the kept vehicles’ tanks hold ${fuelText(kept)} more`,
      }
    : { fuel: rig, fuelTitle: 'Fuel in the tank, and in jerrycans' };
}

/** Where the group being played is, and what it holds, for the status bars. */
export function holdings(ctx: WastesContext, w: WastesWorld) {
  const foot = onFoot(w);
  return {
    at: foot ? w.position : rigHex(w),
    dayTitle: `Eighths of the day left for ${w.away && !partyRides(w) ? 'walking' : 'driving'}`,
    bullets: ammo(w).bullets,
    scrap: pack(w).scrap,
    cash: present(w).reduce((sum, o) => sum + o.cash, 0),
    ...fuelChip(ctx, w),
  };
}

/** Where an operator is when not with the group being played, or null. */
export const placeTag = (w: WastesWorld, id: string): string | null =>
  elsewhere(w, id) && (onFoot(w) ? 'at the rig' : partyVehicle(w) ? 'with the party' : 'on foot');

/** Who the group being played is without, for lists that show only it; null with no one missing. */
export function absentNote(w: WastesWorld): string | null {
  const gone = w.crew.filter((o) => placeTag(w, o.id)).map((o) => o.name);
  if (gone.length === 0) return null;
  const who = gone.length > 3 ? count(gone.length, 'operator') : list.format(gone);
  const where = onFoot(w)
    ? 'With the rig'
    : partyVehicle(w)
      ? 'Out with the party'
      : 'Away on foot';
  return `${where}, and not shown here: ${who}.`;
}

/** Who and what of one kind the other group has, for lists of this one's; null with nothing there. */
export function elsewhereNote(w: WastesWorld, of: 'magic' | 'paydata'): string | null {
  if (!w.away) return null;
  const other = onFoot(w) ? w.stash : w.away.finds;
  const n = of === 'magic' ? other.magic.length + other.grimoires.length : other.paydata.length;
  const goods = of === 'magic' ? count(n, 'magic item') : `${n} paydata`;
  const held = n > 0 ? `${goods} ${onFoot(w) ? 'in the rig' : 'with the party'}.` : null;
  return [absentNote(w), held].filter(Boolean).join(' ') || null;
}

/** Why what needs the rig can't be done now, once for a whole panel, or null. */
export function rigReason(w: WastesWorld): string | null {
  const why = needsRig(w);
  return why && sentence(why);
}

/** Everyone who can stay with the rig, a row each: the crew, then the guards. */
export const stayRows = (
  ctx: WastesContext,
  w: WastesWorld,
): { id: string; name: string; line: string }[] => [
  ...w.crew.map((o) => ({ id: o.id, name: o.name, line: `HP ${o.hp}/${o.maxHp}` })),
  ...guardsOf(w).map((g) => ({
    id: g.id,
    name: g.name,
    line: `${guardType(ctx, g).name}, HP ${g.hp}/${statLine(ctx, g).hp}`,
  })),
];

/** What leaving means (leaveView), and who won't wait for a seat. */
export function leaveNotes(ctx: WastesContext, w: WastesWorld, view: LeaveView): string[] {
  const waiting = freedWaiting(ctx, w);
  return [
    ...view.notes,
    ...(waiting
      ? [`${captiveName(waiting)} is waiting on a seat, and will go their own way.`]
      : []),
  ];
}

/** "2 go, 1 stays · 60 bullets · 2 fuel": the choice, by the button that makes it. */
export function leaveSummary(view: LeaveView, bullets: number, fuel: number): string {
  const go = view.going.length;
  const stay = view.staying.length;
  return [
    `${go} go${go === 1 ? 'es' : ''}, ${stay} stay${stay === 1 ? 's' : ''}`,
    count(bullets, 'bullet'),
    ...(fuel > 0 ? [`${tenths(fuel)} fuel`] : []),
  ].join(' · ');
}

export interface RigNews {
  /** The day it came to light. */
  day: number;
  text: string;
  read: boolean;
}

/** The latest night something happened at the parked rig, or null. */
export function rigNews(ctx: WastesContext, w: WastesWorld): RigNews | null {
  const { away } = w;
  if (!away) return null;
  const told = (day: number) => ({ day, read: away.newsRead >= day });
  if (away.lastNight && away.lastNight.event !== 'quiet')
    return { ...told(w.day), text: rigNightText(ctx, w) as string };
  if (!away.trouble) return null;
  const { day, ...lastNight } = away.trouble;
  const then = { ...w, away: { ...away, lastNight } };
  return { ...told(day), text: rigNightText(ctx, then) as string };
}

/** The parked rig's facts, each with its name, or none while the crew is with it. */
export function rigFacts(ctx: WastesContext, w: WastesWorld): { name: string; text: string }[] {
  const rig = parkedRig(ctx, w);
  if (!rig) return [];
  const { walk } = rig;
  const there = groupsView(ctx, w).find((g) => g.id === 'rig');
  const people = there?.people.map(
    (p) => `${p.name}${p.guard ? ', guard' : ''} (HP ${p.hp}${p.maxHp ? `/${p.maxHp}` : ''})`,
  );
  const news = rigNews(ctx, w);
  const night = rigNightText(ctx, w);
  return [
    { name: 'Where', text: rig.where },
    {
      name: 'How far',
      text: !walk
        ? 'No way there on foot.'
        : walk.hexes === 0
          ? 'Here'
          : `${walk.hexes} hex${walk.hexes === 1 ? '' : 'es'}, ${count(Number(walk.days.toFixed(1)), 'day')} on foot`,
    },
    { name: 'Hit points', text: `${rig.hp}/${rig.maxHp}` },
    {
      name: 'Fuel',
      text: `${tenths(rig.fuel)} of ${rig.tank} in the tank, ${tenths(rig.spare)} in jerrycans`,
    },
    {
      name: 'In it',
      text: `${count(w.stash.bullets, 'bullet')}, ${w.stash.scrap} scrap`,
    },
    { name: 'Who is there', text: people?.join(', ') || 'No one' },
    { name: 'Nights parked', text: `${rig.nights}` },
    {
      name: 'Foes',
      text: rig.odds === null ? 'None come here' : `Come 1 night in ${rig.odds}`,
    },
    { name: 'Last night', text: night ?? 'Not parked overnight yet' },
    ...(news && news.text !== night
      ? [{ name: `Night before day ${news.day}`, text: news.text }]
      : []),
  ];
}

/** What the foes are doing, after who they are: to the rig, or to a party on foot. */
export function foesDo(w: WastesWorld, vehicles: boolean): string {
  const enc = w.encounter;
  const us = onFoot(w) ? 'party' : 'rig';
  if (enc?.ambush === 'surprised') return 'hit the camp before anyone wakes.';
  if (enc?.ambush === 'spotted') return 'creep up on the camp, but the crew saw them coming.';
  if (enc?.caught) return `have the ${us}.`;
  return enc?.hostile
    ? `come at the ${us}${vehicles ? ' in their vehicles' : ' on foot'}.`
    : `watch the ${us} pass.`;
}

/** How the party went: "on foot", or "in the car". */
function goes(ctx: WastesContext, w: WastesWorld): string {
  const v = partyVehicle(w);
  return v ? `in ${theVehicle(ctx, v)}` : 'on foot';
}

/** A fight at the parked rig: where it is and who is there for it, or null for any other. */
export function rigFight(ctx: WastesContext, w: WastesWorld): { at: string; who: string } | null {
  if (!w.away || onFoot(w)) return null;
  const crew = present(w).map((o) => o.name);
  const guards = presentGuards(w).map((g) => g.name);
  const names = [...crew, ...guards];
  const many = [
    ...some(crew.length, `${crew.length} of the crew`),
    ...some(guards.length, count(guards.length, 'guard')),
  ];
  const who = list.format(names.length > 3 ? many : names);
  return {
    at: `At the parked rig, ${placeOf(ctx, w, rigHex(w))}`,
    who: `${who} ${names.length === 1 ? 'is' : 'are'} there to fight. The party is away ${goes(ctx, w)} at ${placeOf(ctx, w, w.position)}.`,
  };
}

/** How play came back to the rig from a lost or beaten party, or null once read. */
export function handoverView(
  ctx: WastesContext,
  w: WastesWorld,
): { title: string; lines: string[] } | null {
  const { handover } = w;
  if (!handover) return null;
  const { brought, guardsLost, vehicle, ...h } = handover;
  const lost = [
    ...some(h.bullets, count(h.bullets, 'bullet')),
    ...some(h.scrap, `${h.scrap} scrap`),
    ...some(h.fuel, `${tenths(h.fuel)} fuel`),
    ...some(h.components, count(h.components, 'special component')),
    ...some(h.supplies, `${dollars(h.supplies)} of cyber supplies`),
    ...some(h.remoteLinks, count(h.remoteLinks, 'remote link kit')),
    ...some(h.implants, count(h.implants, 'removed implant')),
    ...some(h.magic, count(h.magic, 'magic item')),
    ...some(h.grimoires, count(h.grimoires, 'grimoire')),
    ...some(h.parts, count(h.parts, 'vehicle part')),
    ...some(h.paydata, `${h.paydata} paydata`),
    ...h.cargo,
    ...(vehicle ? [`${theVehicle(ctx, { model: vehicle })} it went in`] : []),
  ];
  return {
    title: brought.length > 0 ? 'The party was beaten' : 'The party is lost',
    lines: [
      brought.length > 0
        ? `Those at the rig spent a day bringing in ${list.format(brought)}.`
        : `No one who left ${vehicle ? `in ${theVehicle(ctx, { model: vehicle })}` : 'on foot'} is alive.`,
      ...(guardsLost.length > 0 ? [`Gone with the party: ${list.format(guardsLost)}.`] : []),
      lost.length > 0
        ? `What the party carried is lost: ${list.format(lost)}.`
        : 'The party carried nothing to lose.',
      `You play on from the rig at ${placeOf(ctx, w, w.position)}, with ${list.format([...w.crew, ...guardsOf(w)].map((o) => o.name))}.`,
      ...(w.encounter ? ['Foes are at the rig now.'] : []),
    ],
  };
}
