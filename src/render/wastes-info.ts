// What the crew knows of a hex on a Chrome Wastes map, for the overlay on it: the drive from the
// rig first, then the land, a site and its services, a highway off the map, a wreck, and what a
// scout saw.
import type { WastesSite, WastesWorld } from '../data/schemas/cwn/index.ts';
import { driveFuel } from '../game/cwn/wastes/convoy-fuel.ts';
import { foesText } from '../game/cwn/wastes/groups.ts';
import { route, viewOf } from '../game/cwn/wastes/map.ts';
import { rigHex } from '../game/cwn/wastes/party.ts';
import { siteAt } from '../game/cwn/wastes/sites.ts';
import { paceOf } from '../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { wreckAt } from '../game/cwn/wastes/wrecks.ts';
import { lowFuel } from '../game/cwn/wastes/low-fuel.ts';
import { hexSteps } from '../rules/cwn/wastes.ts';
import { hexKey, type Hex } from '../rules/hex.ts';

export interface HexInfo {
  title: string;
  lines: string[];
}

const DANGER = { road: 'Highway', ordinary: 'Open ground', dangerous: 'Dangerous ground' };

/** A site's services, in words. */
export function servicesOf(site: WastesSite): string[] {
  if (site.kind === 'crawl') return ['A site to go into'];
  const s = site.services;
  return [
    ...(s.fuel ? [`Fuel${s.credits ? ', and credits taken' : ''}`] : []),
    ...(s.trade ? ['Trade post'] : []),
    ...(s.trade ? ['Fuel bartered for scrap'] : []),
    ...(s.doc ? [`Street doc: ${s.doc.name}`] : []),
    ...(s.workshop ? ['Garage'] : []),
    ...(s.codesmith ? ['Codesmith'] : []),
  ];
}

/** The way there: hexes, eighths of the day, days, and, driving, the fuel the group's vehicles burn. */
function drive(ctx: WastesContext, w: WastesWorld, path: readonly Hex[] | null): string {
  const view = viewOf(ctx.content, w.map);
  if (!path) return 'No way there from here.';
  // Foes at the parked rig bring its crew into play, but it's the party that travels.
  const going = w.away ? { ...w, encounter: null } : w;
  const t = paceOf(ctx, going);
  const steps = path.reduce((n, x) => n + hexSteps(view.danger(x) === 'road', t), 0);
  const fuel = driveFuel(ctx, going, steps);
  const days = steps / t.stepsPerDay;
  const away = `${path.length} hex${path.length === 1 ? '' : 'es'} away: ${steps} eighths of`;
  return fuel
    ? `${away} driving (${days.toFixed(1)} days), about ${fuel.need.toFixed(1)} fuel.`
    : `${away} walking (${days.toFixed(1)} days).`;
}

export function wastesHexInfo(
  ctx: WastesContext,
  w: WastesWorld,
  h: Hex,
  preview?: readonly Hex[] | null,
  /** The settlements here to find the next jobs in (next-jobs.ts). */
  work: ReadonlyMap<string, string> = new Map(),
): HexInfo {
  const view = viewOf(ctx.content, w.map);
  const key = hexKey(h);
  const here = key === hexKey(w.position);
  const offer = work.get(key);
  const offers = offer ? [offer] : [];
  const where = here
    ? [w.away ? 'The party is here.' : 'The rig is here.']
    : [drive(ctx, w, preview === undefined ? route(view, w.position, h, paceOf(ctx, w)) : preview)];
  if (w.away && key === hexKey(rigHex(w))) where.push('The rig is parked here.');
  const site = siteAt(ctx, w, h);
  if (!(w.explored[w.map] ?? []).includes(key))
    return {
      title: offer && site ? site.name : 'Unexplored',
      lines: [...where, ...offers, 'No one in the crew has seen this land.'],
    };
  const terrain = view.terrain(h);
  const exit = view.exit(h);
  const scouted = w.scouted[key];
  const entry = scouted === undefined || scouted < 0 ? null : view.map.encounters[scouted];
  return {
    title: site?.name ?? terrain.name,
    lines: [
      ...where,
      ...offers,
      terrain.passable
        ? `${terrain.name} · ${DANGER[view.danger(h)]}`
        : `${terrain.name}: impassable`,
      ...(site ? servicesOf(site) : []),
      ...(exit ? [`Off the map: ${exit.name}`] : []),
      ...(wreckAt(ctx, w, h) ? ['A wreck with fuel to siphon'] : []),
      ...(scouted === undefined
        ? []
        : [
            entry
              ? `Scouted: ${foesText(ctx, entry, w.scoutedGroups[key])} waiting`
              : 'Scouted: nothing moving',
          ]),
    ],
  };
}

/** A warning when the fuel aboard won't reach the nearest pump on this map, or null. */
export function lowFuelWarning(ctx: WastesContext, w: WastesWorld): string | null {
  const low = lowFuel(ctx, w);
  if (!low) return null;
  // Tenths: the need rounds up and the fuel aboard down, so a shortfall never reads as enough.
  const need = Math.ceil(low.need * 10 - 1e-6);
  const carried = Math.min(Math.floor(low.carried * 10 + 1e-6), need - 1);
  return `Low fuel: ${(carried / 10).toFixed(1)} aboard, ${(need / 10).toFixed(1)} to reach ${low.site.name}.`;
}
