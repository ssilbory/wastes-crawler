// Lining up the fight with an encounter met in the Chrome Wastes (meetings.ts), for the player or
// for the game to play (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Encounters).
import type { WastesRoadLine, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { layGround } from '../combat/ground.ts';
import { startBattle } from '../combat/round.ts';
import type { Battle } from '../combat/types.ts';
import { groupFoes } from './groups.ts';
import { raidedCamp, tableOf } from './meetings.ts';
import { riders } from './road-fight.ts';
import { crewSide, groupRides, guardSide, passengerSide } from './party-side.ts';
import { beginVehicleRaid } from './vehicle-raid.ts';
import type { WastesContext } from './world.ts';

/**
 * The fight with the waiting encounter, at far range if a scout saw them coming, close otherwise.
 * The crew can ride in a working rig and kept vehicles, or a party in its own (vendor/cwn-srd/
 * 2.4.8), and yields initiative when choosing to attack foes on foot from them (Sam's call,
 * changes 2.4.2). A vehicle raid is the camp's own fight (vehicle-raid.ts).
 */
export function beginFight(ctx: WastesContext, w: WastesWorld, rng: Rng, fromRig = false): Battle {
  const enc = w.encounter;
  if (!enc) throw new Error('no encounter');
  const camp = raidedCamp(ctx, enc);
  if (camp) return beginVehicleRaid(ctx, w, rng, camp);
  const band = enc.scouted ? 'far' : 'close';
  const e = tableOf(ctx, w)[enc.entry] as WastesRoadLine;
  const foes = e.ride ? riders(ctx, e, e.ride, enc.count, band) : groupFoes(ctx, e, enc, band);
  // 2.4.2.2 (Sam's call, Camp): foes who hit the camp unseen find the crew in the rig, if it runs.
  const surprised = enc.ambush === 'surprised';
  const mounted = groupRides(w) && (Boolean(e.ride) || fromRig || surprised);
  const b = startBattle(
    rng,
    [
      ...crewSide(ctx, w, band, mounted),
      ...guardSide(ctx, w, band, mounted),
      ...passengerSide(ctx, w, band, mounted),
      ...foes,
    ],
    mounted && !e.ride && !surprised ? 'enemy' : undefined,
    surprised ? 'party' : undefined,
  );
  b.access = { ...w.access };
  const { maps } = ctx.rules.grounds;
  return layGround(b, rng, ctx.rules, maps[w.map]);
}
