// Programs in the wastes (vendor/cwn-srd/ 4.3.1 Acquiring Programs, 4.3.2 Writing Programs): buying
// Verbs and Subjects from a settlement's codesmith at SRD prices and the map's markup, writing
// them with Program skill while the crew waits.
import type {
  Operator,
  ProgramSubject,
  ProgramVerb,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { WRITE_MIN_PROGRAM, writeCapacity, writeDays } from '../../../rules/cwn/hacking.ts';
import type { Rng } from '../../../rules/rng.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { turnedBefore } from './infection.ts';
import { passDays } from './rig-fights.ts';
import { atRig, transferBlock } from './storage.ts';
import { elsewhere } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

export type Program = (ProgramVerb | ProgramSubject) & { kind: 'verb' | 'subject' };

/** Every Verb and Subject (4.3.3, 4.3.4). */
export function programs(ctx: WastesContext): Program[] {
  return [
    ...ctx.data['program-verbs'].map((v) => ({ ...v, kind: 'verb' as const })),
    ...ctx.data['program-subjects'].map((s) => ({ ...s, kind: 'subject' as const })),
  ];
}

const opIn = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id);
const update = (w: WastesWorld, o: Operator) => {
  replaceOperator(w, o.id, o);
};

/** Buys a program from the codesmith here (4.3.1: "any competent hacker will know where"). */
export function buyProgram(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  id: string,
  pay: Payment,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const site = siteHere(ctx, w);
  if (!site?.services.codesmith) return 'there’s no codesmith here';
  const program = programs(ctx).find((p) => p.id === id);
  const o = opIn(w, operatorId);
  if (!program || !o) return 'no such program or operator';
  if (o.programs.some((p) => p.id === id)) return `${o.name} already has ${program.name}`;
  const price = priceHere(ctx, w, program.cost);
  const unpaid = paymentProblem(site as WastesSite, pay) ?? payFor(ctx, w, price, pay);
  if (unpaid) return unpaid;
  const buyer = opIn(w, operatorId) as Operator;
  update(w, {
    ...buyer,
    programs: [...buyer.programs, { id, kind: program.kind, from: 'bought' }],
  });
  addLog(w, `${o.name} buys ${program.name} from the codesmith at ${site.name} for $${price}.`);
  return null;
}

/** How many of their own written programs an operator keeps up. */
export const writtenCount = (o: Operator): number =>
  o.programs.filter((p) => p.from === 'written').length;

/** How many written programs an operator can keep up (4.3.2, and Expert Programmer). */
export function writeRoom(o: Operator): number {
  // Expert Programmer keeps up the character level plus two more, at either Focus level.
  const expert = o.foci.some((f) => f.id === 'expert-programmer');
  return writeCapacity(o.skills.program ?? null, expert ? o.level : null);
}

/**
 * 4.3.2: writes a Verb or Subject: Program-1 or better, a week less a day per Program level, and
 * only as many written programs as they can keep up. The crew waits.
 */
export function writeProgram(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operatorId: string,
  id: string,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const o = opIn(w, operatorId);
  const program = programs(ctx).find((p) => p.id === id);
  if (!o || !program) return 'no such program or operator';
  const skill = o.skills.program ?? -1;
  if (skill < WRITE_MIN_PROGRAM) return 'writing programs takes Program-1';
  if (o.programs.some((p) => p.id === id)) return `${o.name} already has ${program.name}`;
  if (writtenCount(o) >= writeRoom(o))
    return `${o.name} can keep up only ${writeRoom(o)} written programs`;
  const days = writeDays(skill);
  addLog(w, `${o.name} sits down to write ${program.name}: ${days} days.`);
  passDays(ctx, w, rng, days);
  if (turnedBefore(w, o, `${program.name} was written`)) return null;
  const writer = opIn(w, operatorId) as Operator;
  update(w, {
    ...writer,
    programs: [...writer.programs, { id, kind: program.kind, from: 'written' }],
  });
  addLog(w, `Day ${w.day}. ${o.name} finishes ${program.name}.`);
  return null;
}

/** Drops a program at the rig: written code abandoned must be written again from scratch (4.3.2). */
export function dropProgram(w: WastesWorld, operatorId: string, id: string): string | null {
  const stop = transferBlock(w, operatorId) ?? (atRig(w) ? null : 'Return to the rig first.');
  if (stop) return stop;
  const o = opIn(w, operatorId);
  if (!o?.programs.some((p) => p.id === id)) return 'they don’t have that program';
  update(w, {
    ...o,
    programs: o.programs.filter((p) => p.id !== id),
    onStick: o.onStick.filter((p) => p !== id),
    loaded: o.loaded.filter((l) => l !== id),
  });
  return null;
}
