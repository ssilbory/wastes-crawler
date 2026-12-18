// Leaving the rig parked and getting back in (docs/rules-adaptation.md, Chrome Wastes: Leaving the
// rig): who goes on foot, and the bullets and fuel they take.
import type { Away, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { syncJobs } from '../jobs/progress.ts';
import { partWithFreed } from './captives.ts';
import { guardsOf, needsRig, party, partyGuards } from './party.ts';
import { busy, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export interface Leaving {
  /** The operators and guards who stay with the rig, by id; everyone else goes. */
  stay: readonly string[];
  /** Bullets the party takes; an even share for each who goes if not given. */
  bullets?: number;
  /** Fuel it takes from the jerrycans; none if not given. */
  fuel?: number;
}

/** An even share of the bullets for each who goes. */
export function evenShare(w: WastesWorld, stay: readonly string[]): number {
  const going = w.crew.filter((o) => !stay.includes(o.id)).length;
  return Math.floor((w.stash.bullets * going) / w.crew.length);
}

/** The most fuel a party can carry on foot: so much for each operator and guard in it. */
export function footFuelMost(ctx: WastesContext, w: WastesWorld, stay?: readonly string[]): number {
  const goers = stay
    ? [...w.crew, ...guardsOf(w)].filter((x) => !stay.includes(x.id)).length
    : party(w).length + partyGuards(w).length;
  return goers * ctx.content.fuel.footUnits;
}

/** Why the crew can't leave the rig this way now, or null. */
export function leaveProblem(
  ctx: WastesContext,
  w: WastesWorld,
  { stay, bullets = 0, fuel = 0 }: Leaving,
): string | null {
  const why = busy(w);
  if (why) return why;
  if (w.away) return 'the rig is already parked';
  if (stay.some((id) => ![...w.crew, ...guardsOf(w)].some((x) => x.id === id)))
    return 'no such operator';
  if (w.crew.every((o) => stay.includes(o.id))) return 'someone has to go';
  if (!Number.isInteger(bullets) || bullets < 0 || bullets > w.stash.bullets)
    return `take from 0 to ${w.stash.bullets} bullets`;
  const most = Math.min(w.rig.spare, footFuelMost(ctx, w, stay));
  return fuel >= 0 && fuel <= most ? null : `take from 0 to ${most} fuel`;
}

/** Parks the rig where it stands: those staying keep it, and the rest go on foot. */
export function leaveRig(ctx: WastesContext, w: WastesWorld, leaving: Leaving): string | null {
  const why = leaveProblem(ctx, w, leaving);
  if (why) return why;
  const { stay, bullets = evenShare(w, stay), fuel = 0 } = leaving;
  // Someone waiting on a seat can't wait with no one to put off.
  partWithFreed(ctx, w);
  const { stash } = w;
  const going = (id: string | null | undefined) =>
    w.crew.some((o) => o.id === id && !stay.includes(o.id));
  const away: Away = {
    rigAt: { ...w.position },
    stayed: w.crew.filter((o) => stay.includes(o.id)).map((o) => o.id),
    bullets,
    fuel,
    // Linked items and the files on a deck go where their owner goes.
    finds: {
      scrap: 0,
      components: 0,
      supplies: 0,
      remoteLinks: 0,
      paydata: stash.paydata.filter((d) => going(d.holder)),
      cargo: [],
      implants: [],
      magic: stash.magic.filter((m) => going(m.linked)),
      grimoires: [],
    },
    nights: 0,
    lostRest: false,
    rigEncounter: null,
    beaten: false,
    lastNight: null,
    trouble: null,
    newsRead: 0,
    ride: null,
  };
  stash.bullets -= bullets;
  stash.paydata = stash.paydata.filter((d) => !going(d.holder));
  stash.magic = stash.magic.filter((m) => !going(m.linked));
  w.rig.spare -= fuel;
  w.away = away;
  w.passengers = w.passengers.map((p) =>
    p.kind === 'guard' ? { ...p, post: stay.includes(p.id) ? 'rig' : 'party' } : p,
  );
  const names = (stays: boolean) =>
    [...w.crew, ...guardsOf(w)]
      .filter((o) => stay.includes(o.id) === stays)
      .map((o) => o.name)
      .join(', ');
  const at = siteHere(ctx, w)?.name ?? hexKey(w.position);
  addLog(
    w,
    `The rig is parked at ${at} with ${names(true) || 'no one in it'}. On foot with ${bullets} bullets: ${names(false)}.`,
  );
  return null;
}

/** Why the party can't get back in the rig now, or null. */
export function rejoinProblem(w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  if (!w.away) return 'the crew is with the rig';
  return hexKey(w.away.rigAt) === hexKey(w.position) ? null : needsRig(w);
}

/** The party gets back in the rig on its hex, with everything it carried. */
export function rejoinRig(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = rejoinProblem(w);
  if (why) return why;
  const { bullets, fuel, finds, ride } = w.away as Away;
  const { stash } = w;
  w.away = null;
  w.rig.spare += fuel;
  w.stash = {
    ...stash,
    bullets: stash.bullets + bullets,
    scrap: stash.scrap + finds.scrap,
    components: stash.components + finds.components,
    supplies: stash.supplies + finds.supplies,
    remoteLinks: stash.remoteLinks + finds.remoteLinks,
    paydata: [...stash.paydata, ...finds.paydata],
    cargo: [...stash.cargo, ...finds.cargo],
    implants: [...stash.implants, ...finds.implants],
    magic: [...stash.magic, ...finds.magic],
    grimoires: [...stash.grimoires, ...finds.grimoires],
    vehicles: ride ? [...stash.vehicles, ride] : stash.vehicles,
  };
  addLog(w, 'The party is back at the rig.');
  syncJobs(ctx, w, rng);
  return null;
}
