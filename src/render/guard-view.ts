// Hired guards in words (docs/rules-adaptation.md, Chrome Wastes: Hired guards): who is for hire
// here, at what wage and why not, each guard the crew has, and the day's wage bill. Pure.
import type { Guard, WastesWorld } from '../data/schemas/cwn/index.ts';
import { npcCombatant } from '../game/cwn/combat/foes.ts';
import { hasQuarters } from '../game/cwn/wastes/care.ts';
import { guardsForHire, guardType, hireProblem, wageBill } from '../game/cwn/wastes/guards.ts';
import { guardsOf } from '../game/cwn/wastes/party.ts';
import { statLine } from '../game/cwn/wastes/passengers.ts';
import { busy } from '../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { NPC_STRAIN_MAX } from '../rules/cwn/injury.ts';
import { foeStats } from './cwn-foes-view.ts';
import { sentence } from './job-view.ts';
import { dollars } from './money-text.ts';
import { placeTag } from './split-view.ts';

const signed = (n: number) => (n < 0 ? `${n}` : `+${n}`);

export interface HireRow {
  key: string;
  name: string;
  /** "Street muscle · $50 a day". */
  line: string;
  /** Their numbers in a fight, as Known foes gives a foe's. */
  stats: string;
  /** Why one can't be hired now, as a sentence, or null. */
  problem: string | null;
}

/** The kinds of guard for hire where the crew is, each with its stat line, wage, and any bar. */
export function hireRows(ctx: WastesContext, w: WastesWorld): HireRow[] {
  return guardsForHire(ctx, w).map((t) => {
    const npc = statLine(ctx, t);
    const why = hireProblem(ctx, w, t.id);
    return {
      key: t.id,
      name: t.name,
      line: `${t.name} · ${dollars(t.wage)} a day`,
      stats: `${foeStats(npcCombatant(ctx.data, npc, 0, 'close'))}, skill ${signed(npc.skill)}`,
      problem: why && sentence(why),
    };
  });
}

/** When guards are paid: after the living costs, if the crew has quarters to pay for (Living). */
export const payTime = (ctx: WastesContext, w: WastesWorld): string =>
  hasQuarters(ctx, w) ? 'each morning after living costs' : 'each morning';

/** "Wages: $150 a day for 2 guards, paid each morning after living costs." */
export function wageText(ctx: WastesContext, w: WastesWorld): string {
  const n = guardsOf(w).length;
  if (n === 0) return 'No guards are hired.';
  const who = n === 1 ? '1 guard' : `${n} guards`;
  return `Wages: ${dollars(wageBill(w))} a day for ${who}, paid ${payTime(ctx, w)}.`;
}

/** "Ash Vega, guard · 3/10 HP · Street muscle · $50 a day · at the rig": a guard's crew row. */
export function guardLine(ctx: WastesContext, w: WastesWorld, g: Guard): string {
  const place = placeTag(w, g.id);
  return [
    `${g.name}, guard`,
    `${g.hp}/${statLine(ctx, g).hp} HP`,
    guardType(ctx, g).name,
    `${dollars(g.wage)} a day`,
    ...(place ? [place] : []),
  ].join(' · ');
}

export interface GuardNote {
  lines: string[];
  /** Why they can't be dismissed now, as a sentence, or null. */
  problem: string | null;
}

/** A guard in full: what they are, how hurt and strained, where, and what they do and don't. */
export function guardNote(ctx: WastesContext, w: WastesWorld, g: Guard): GuardNote {
  const place = placeTag(w, g.id);
  const why = busy(w);
  return {
    lines: [
      `${guardType(ctx, g).name}, hired at ${dollars(g.wage)} a day.`,
      `HP ${g.hp}/${statLine(ctx, g).hp} · System Strain ${g.strain} of ${NPC_STRAIN_MAX}.`,
      ...(place ? [`${place === 'on foot' ? 'Away on foot' : 'With the rig'}.`] : []),
      'Guards fight alongside the crew and the game plays them. They get no XP, loot, or gear, and do no camp jobs.',
    ],
    problem: why && sentence(why),
  };
}
