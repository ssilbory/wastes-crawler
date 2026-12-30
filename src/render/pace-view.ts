// What the Offroad Package does for the rig's pace, in words
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.2; docs/rules-adaptation.md, Chrome
// Wastes: Speed). Pure.
import type { WastesWorld } from '../data/schemas/cwn/index.ts';
import { loadoutOf, type VehicleRef } from '../game/cwn/wastes/chassis.ts';
import { givesOffroad } from '../game/cwn/wastes/pace.ts';
import type { RigDesign, WastesContext } from '../game/cwn/wastes/world.ts';
import { tooSmallFor } from './quarters-view.ts';

/** How a rig without the package travels. */
export function noOffroadText(ctx: WastesContext): string {
  const { offroadSteps, unfittedOffroadSteps, stepsPerDay } = ctx.content.travel;
  const hexes = (steps: number) => Math.floor(stepsPerDay / steps);
  return `With no Offroad Package, the rig covers ${hexes(unfittedOffroadSteps)} hexes a day off the highway, not ${hexes(offroadSteps)}, and burns fuel to match.`;
}

/** The same for the rig sheet, or null while the rig has one. */
export const offroadLine = (ctx: WastesContext, w: WastesWorld): string | null =>
  givesOffroad(ctx, loadoutOf(ctx, w).fittings) ? null : noOffroadText(ctx);

/** What to know before setting out in a rig built like this, or null if it has one. */
export function offroadHint(ctx: WastesContext, design: RigDesign): string | null {
  if (givesOffroad(ctx, design.fittings)) return null;
  const small = tooSmallFor(ctx, design, (id) => givesOffroad(ctx, [id]));
  return (
    noOffroadText(ctx) +
    (small ? ` A ${small.name} can’t have one: it takes a ${small.needs} vehicle.` : '')
  );
}

/** What the package does on this vehicle, for the garage. */
export function offroadNote(ctx: WastesContext, ref: VehicleRef): string {
  const { offroadSteps, unfittedOffroadSteps } = ctx.content.travel;
  return ref === 'rig'
    ? `Off the highway, a hex takes the rig ${offroadSteps} eighths of a day with it, and ${unfittedOffroadSteps} without.`
    : 'The rig sets the pace: on another vehicle it does nothing.';
}
