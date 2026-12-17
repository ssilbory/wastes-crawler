// Hired guards (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Hired guards): settlements
// sell them by the day (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.2.2 wages, 5.4.0 stat
// lines), each for a seat in the rig.
import type { Guard, GuardType, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { payroll } from '../../../rules/cwn/guards.ts';
import type { Rng } from '../../../rules/rng.ts';
import { viewOf } from './map.ts';
import { payFromStash, purseWorth } from './money.ts';
import { guardsOf, needsRig } from './party.ts';
import { removePassenger, seatFree, statLine } from './passengers.ts';
import { busy, siteHere } from './sites.ts';
import { addLog, rigStats, type WastesContext } from './world.ts';

/** What a guard was hired as; a loaded save keeps only those the content has. */
export const guardType = (ctx: WastesContext, g: Pick<Guard, 'type'>): GuardType =>
  ctx.content.guards.find((t) => t.id === g.type) as GuardType;

/** The guards for hire where the crew is: at a settlement or a gate, those its map's depth allows. */
export function guardsForHire(ctx: WastesContext, w: WastesWorld): GuardType[] {
  const site = siteHere(ctx, w);
  if (!site || site.kind === 'crawl') return [];
  const { depth } = viewOf(ctx.content, w.map).map;
  return ctx.content.guards.filter((t) => t.minDepth <= depth);
}

/** What the guards cost a day. */
export const wageBill = (w: WastesWorld): number => guardsOf(w).reduce((sum, g) => sum + g.wage, 0);

/** Why the crew can't hire this kind of guard now, or null. */
export function hireProblem(ctx: WastesContext, w: WastesWorld, type: string): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  const t = guardsForHire(ctx, w).find((x) => x.id === type);
  if (!t) return 'no such guard is for hire here';
  if (!seatFree(ctx, w)) return `the rig carries ${rigStats(ctx, w).crew}, and every seat is taken`;
  const worth = purseWorth(ctx, w);
  return worth < t.wage ? `that’s $${t.wage}, and the rig holds $${worth}` : null;
}

/** An id no one in the crew or aboard has: every combatant in a fight needs one of their own. */
function freshId(w: WastesWorld): string {
  const taken = new Set([...w.crew, ...w.passengers].map((x) => x.id));
  let n = 1;
  while (taken.has(`guard-${n}`)) n += 1;
  return `guard-${n}`;
}

/** A name from the content's list, unlike anyone's along while there are any left. */
function freshName(ctx: WastesContext, w: WastesWorld, rng: Rng): string {
  const taken = new Set([...w.crew, ...w.passengers].map((x) => x.name));
  const free = ctx.content.guardNames.filter((n) => !taken.has(n));
  const names = free.length > 0 ? free : ctx.content.guardNames;
  return names[rng.int(0, names.length - 1)] as string;
}

/** Hires a guard, with today's wage paid up front as living is: bullets first, then scrap. */
export function hireGuard(
  ctx: WastesContext,
  w: WastesWorld,
  type: string,
  rng: Rng,
): string | null {
  const why = hireProblem(ctx, w, type);
  if (why) return why;
  const { id, name: job, npc, wage } = guardType(ctx, { type });
  payFromStash(ctx, w, wage);
  const name = freshName(ctx, w, rng);
  const hp = statLine(ctx, { npc }).hp;
  w.passengers = [
    ...w.passengers,
    { id: freshId(w), kind: 'guard', type: id, name, npc, hp, wage, strain: 0, post: 'party' },
  ];
  addLog(w, `${name} signs on for $${wage} a day (${job.toLowerCase()}).`);
  return null;
}

/** Lets a guard go, wherever they are, with nothing back for the day. */
export function dismissGuard(w: WastesWorld, id: string): string | null {
  const why = busy(w);
  if (why) return why;
  const g = guardsOf(w).find((x) => x.id === id);
  if (!g) return 'no such guard';
  removePassenger(w, id);
  addLog(w, `${g.name} is paid off and leaves.`);
  return null;
}

/** 3.2.2: the day's wages, from both purses as living is; the guards it can't pay leave. */
export function payGuards(ctx: WastesContext, w: WastesWorld): void {
  const guards = guardsOf(w);
  if (guards.length === 0) return;
  const { stay, leave } = payroll(guards, purseWorth(ctx, w));
  for (const g of leave) {
    removePassenger(w, g.id);
    addLog(w, `${g.name} leaves: the crew can’t pay the day’s $${g.wage}.`);
  }
  payFromStash(
    ctx,
    w,
    stay.reduce((sum, g) => sum + g.wage, 0),
  );
}

/** Drops guards in a loaded save of a kind the content no longer has. */
export function dropLostGuards(ctx: WastesContext, w: WastesWorld): void {
  const real = new Set(ctx.content.guards.map((t) => t.id));
  w.passengers = w.passengers.filter((p) => p.kind !== 'guard' || real.has(p.type));
}
