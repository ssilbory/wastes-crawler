// Work on the rig's damage (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Field fix, Camp):
// a day's repairs (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.1), and getting a wreck
// running again.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import {
  canRepairVehicle,
  fieldFix,
  repairCost,
  repairPerDay,
} from '../../../rules/cwn/vehicles.ts';
import { rigCrew, rigHex } from './party.ts';
import { siteAt } from './sites.ts';
import { addLog, rigStats, type WastesContext } from './world.ts';

/** Whether those with the rig include an Ace Driver or Roamer, who scrounge parts for free (3.9.1). */
const scrounger = (w: WastesWorld) =>
  rigCrew(w).some((o) => o.foci.some((f) => f.id === 'ace-driver' || f.id === 'roamer'));

/** A Tool Rack or a workshop can get a disabled rig running (Chrome Wastes: Field fix). */
export const canFieldFix = (ctx: WastesContext, w: WastesWorld): boolean =>
  rigStats(ctx, w).services.includes('tool-rack') ||
  siteAt(ctx, w, rigHex(w))?.services.workshop != null;

/** A night's camp job on the rig (Sam's call, Camp): repair times this, and a field fix anywhere. */
export interface RigWork {
  times: number;
  fieldFix: boolean;
}

/**
 * A day at camp spent on the rig. Disabled: a day's work with a Tool Rack or at a workshop
 * brings it to 1 HP. Otherwise the best technician mends 1 + Fix + Drive HP (3.9.1), paying
 * $200 an HP in scrap unless a scrounger is aboard. A parked rig needs someone with it.
 */
export function repairRig(
  ctx: WastesContext,
  w: WastesWorld,
  work: RigWork = { times: 1, fieldFix: false },
): void {
  const crew = rigCrew(w);
  if (crew.length === 0) return;
  const stats = rigStats(ctx, w);
  if (w.rig.hp === 0) {
    if (!work.fieldFix && !canFieldFix(ctx, w)) return;
    w.rig.hp = fieldFix(w.rig.hp);
    addLog(w, 'The crew spends the day getting the rig running again.');
    return;
  }
  const skill = (o: WastesWorld['crew'][number], id: string) => o.skills[id] ?? null;
  const techs = crew.filter((o) => canRepairVehicle(skill(o, 'fix'), skill(o, 'drive')));
  const rate = Math.max(0, ...techs.map((o) => repairPerDay(skill(o, 'fix'), skill(o, 'drive'))));
  let hp = Math.min(stats.hp - w.rig.hp, rate * work.times);
  if (hp <= 0) return;
  let paid = 0;
  if (!scrounger(w)) {
    const per = Math.ceil(repairCost(1, false) / ctx.content.currency.scrap);
    hp = Math.min(hp, Math.floor(w.stash.scrap / per));
    paid = hp * per;
    w.stash.scrap -= paid;
  }
  if (hp === 0) {
    addLog(w, 'The rig needs scrap for parts.');
    return;
  }
  w.rig.hp += hp;
  addLog(w, `The crew mends ${hp} HP of the rig${paid > 0 ? ` with ${paid} scrap` : ''}.`);
}
