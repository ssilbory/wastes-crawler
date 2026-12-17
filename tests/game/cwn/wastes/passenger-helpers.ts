import type { WastesContent, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { addPassenger } from '../../../../src/game/cwn/wastes/passengers.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { ctx, operator } from './helpers.ts';

export const rng = () => createRng('passengers');
export const THUG = 'unaffiliated-street-thug';

/** A crew of this many at Gate Nine; the stock rig seats five. */
export const crewOf = (n: number, c: WastesContext = ctx): WastesWorld =>
  newWastesWorld(
    c,
    Array.from({ length: n }, (_, i) => operator(`op${i}`)),
    rng(),
  );

/** Puts a captive of the shipped content aboard, unhurt. */
export function withCaptive(w: WastesWorld, source = 'water-hauler'): WastesWorld {
  addPassenger(ctx, w, { kind: 'captive', source, name: 'Captured water hauler', npc: THUG });
  return w;
}

/** The line of a map's table that holds this captive. */
export function lineHolding(captive: string, content: WastesContent = ctx.content) {
  const map = content.maps.find((m) => m.encounters.some((e) => e.captive === captive));
  if (!map) throw new Error(`no one holds ${captive}`);
  const entry = map.encounters.findIndex((e) => e.captive === captive);
  return { map: map.id, entry, line: nth(map.encounters, entry) };
}

/** Meets that line on its map, where the rig stands. */
export function meetHolders(w: WastesWorld, captive: string): void {
  const { map, entry } = lineHolding(captive);
  w.map = map;
  w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
}

/** What the passengers aboard belong to, guards aside. */
export const sourcesOf = (w: WastesWorld): string[] =>
  w.passengers.flatMap((p) => (p.kind === 'guard' ? [] : [p.source]));
