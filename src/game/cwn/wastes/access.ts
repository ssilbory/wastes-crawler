// The crew's Access in the wastes (vendor/cwn-srd/ 4.1.3): refreshed once a day, each morning, by
// an hour of reprogramming.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { accessOf } from '../hacking.ts';
import type { WastesContext } from './world.ts';

/** Each operator's full Access for the day. */
export function refreshAccess(ctx: WastesContext, w: WastesWorld): void {
  w.access = Object.fromEntries(w.crew.map((o) => [o.id, accessOf(ctx.data, ctx.rules, o)]));
}
