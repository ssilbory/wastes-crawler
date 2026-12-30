// What a rig with no Living Quarters means for its crew, in words
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.2.1, 3.9.2; docs/rules-adaptation.md, Chrome
// Wastes: Living). Pure.
import type { Vehicle, VehicleFitting, WastesWorld } from '../data/schemas/cwn/index.ts';
import { givesQuarters, hasQuarters } from '../game/cwn/wastes/care.ts';
import type { RigDesign, WastesContext } from '../game/cwn/wastes/world.ts';

/** How a crew lives with no quarters. */
export function noQuartersText(ctx: WastesContext): string {
  const { squatter } = ctx.content.living.strain;
  return `With no Living Quarters in the rig, everyone lives as a squatter: maximum System Strain ${squatter} each. There’s no living cost to pay.`;
}

/** The same for the rig sheet, or null while the crew has quarters. */
export const quartersLine = (ctx: WastesContext, w: WastesWorld): string | null =>
  hasQuarters(ctx, w) ? null : noQuartersText(ctx);

/** A chassis too small for the fitting that does something, and the size that takes, or null. */
export function tooSmallFor(
  ctx: WastesContext,
  design: RigDesign,
  does: (id: string) => boolean,
): { name: string; needs: string } | null {
  // The rules name the fitting that does it, and cwn-check makes sure it's real.
  const fitting = ctx.data['vehicle-fittings'].find((f) => does(f.id)) as VehicleFitting;
  const { name, size } = ctx.data.vehicles.find((v) => v.id === design.model) as Vehicle;
  return size === fitting.minSize ? null : { name, needs: fitting.minSize };
}

/** What to know before setting out in a rig built like this, or null if it has quarters. */
export function quartersHint(ctx: WastesContext, design: RigDesign): string | null {
  if (givesQuarters(ctx, design.fittings)) return null;
  const small = tooSmallFor(ctx, design, (id) => givesQuarters(ctx, [id]));
  const cant = small ? ` A ${small.name} can’t have them: they take a ${small.needs} vehicle.` : '';
  return noQuartersText(ctx) + cant;
}
