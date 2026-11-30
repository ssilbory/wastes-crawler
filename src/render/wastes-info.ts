// What the crew knows of a hex on a Chrome Wastes map, for the panel beside it: the land, a site
// and its services, a highway off the map, what a scout saw there, and the drive from the rig.
import type { WastesSite, WastesWorld } from '../data/schemas/cwn/index.ts';
import { foeName } from '../game/cwn/wastes/encounters.ts';
import { route, viewOf } from '../game/cwn/wastes/map.ts';
import { rigDaily, type WastesContext } from '../game/cwn/wastes/world.ts';
import { fuelForSteps, hexSteps } from '../rules/cwn/wastes.ts';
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
    ...(s.doc ? [`Street doc: ${s.doc.name}`] : []),
    ...(s.workshop ? ['Garage'] : []),
    ...(s.codesmith ? ['Codesmith'] : []),
  ];
}

/** The drive there from the rig: hexes, eighths of the day, days, and fuel. */
function drive(ctx: WastesContext, w: WastesWorld, path: readonly Hex[] | null): string {
  const view = viewOf(ctx.content, w.map);
  if (!path) return 'No way there from here.';
  const t = ctx.content.travel;
  const steps = path.reduce((n, x) => n + hexSteps(view.danger(x) === 'road', t), 0);
  const fuel = fuelForSteps(rigDaily(ctx, w), steps, t.stepsPerDay);
  const days = steps / t.stepsPerDay;
  return `${path.length} hex${path.length === 1 ? '' : 'es'} away: ${steps} eighths of driving (${days.toFixed(1)} days), about ${fuel.toFixed(1)} fuel.`;
}

export function wastesHexInfo(
  ctx: WastesContext,
  w: WastesWorld,
  h: Hex,
  preview?: readonly Hex[] | null,
): HexInfo {
  const view = viewOf(ctx.content, w.map);
  const key = hexKey(h);
  const here = key === hexKey(w.position);
  const where = here
    ? ['The rig is here.']
    : [
        drive(
          ctx,
          w,
          preview === undefined ? route(view, w.position, h, ctx.content.travel) : preview,
        ),
      ];
  if (!(w.explored[w.map] ?? []).includes(key))
    return { title: 'Unexplored', lines: ['No one in the crew has seen this land.', ...where] };
  const terrain = view.terrain(h);
  const found = view.site(h);
  const site =
    found && (found.hiddenUntil === undefined || w.ladder.beaten.includes(found.hiddenUntil))
      ? found
      : null;
  const exit = view.exit(h);
  const scouted = w.scouted[key];
  const entry = scouted === undefined || scouted < 0 ? null : view.map.encounters[scouted];
  return {
    title: site?.name ?? terrain.name,
    lines: [
      terrain.passable
        ? `${terrain.name} · ${DANGER[view.danger(h)]}`
        : `${terrain.name}: impassable`,
      ...(site ? servicesOf(site) : []),
      ...(exit ? [`Off the map: ${exit.name}`] : []),
      ...(scouted === undefined
        ? []
        : [entry ? `Scouted: ${foeName(ctx, entry)} waiting` : 'Scouted: nothing moving']),
      ...where,
    ],
  };
}
