// The rows of the Chrome campaign's windows: leads, contracts, and the foes met
// (docs/rules-adaptation.md, Chrome Wastes: Jobs, Bosses, Known foes). Pure.
import type { LadderRung, WastesWorld } from '../data/schemas/cwn/index.ts';
import { nextRung, rungOf } from '../game/cwn/crawl/ladder.ts';
import { jobOf } from '../game/cwn/jobs/content.ts';
import { ladderOf } from '../game/cwn/wastes/setting.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import type { Hex } from '../rules/hex.ts';
import { knownCwnFoes } from './cwn-foes-view.ts';
import { dropWarning, jobJournal, type JobNote } from './job-view.ts';
import { nextNotes } from './next-jobs.ts';
import { captiveNotes } from './passenger-view.ts';

export interface JournalRow {
  key: string;
  name: string;
  line: string;
  text: string[];
  /** The hex it leads to, or null when that isn't elsewhere on this map. */
  course: Hex | null;
  /** The job it can be given up as, with what that costs. */
  drops: { job: string; warning: string } | null;
}

const row = (key: string, name: string, about: string, text: readonly string[]): JournalRow => ({
  key,
  name,
  line: `${name} · ${about}`,
  text: [...text],
  course: null,
  drops: null,
});

const jobRow = (n: JobNote): JournalRow => ({
  ...row(n.id, n.name, n.status, [n.status, n.text, n.where ?? '']),
  course: n.course,
});

const bossName = (r: LadderRung) => r.boss?.name ?? (r.coreName as string);

/** The captives on their way home, then the jobs taken, those under way first. */
export function contractRows(ctx: WastesContext, w: WastesWorld): JournalRow[] {
  return [
    ...captiveNotes(ctx, w).map((c) => ({
      ...row(c.id, c.name, 'Rescued', ['Rescued', c.text, c.where]),
      course: c.course,
    })),
    ...jobJournal(ctx, w).map((n) => ({
      ...jobRow(n),
      drops: n.status === 'Completed' ? null : { job: n.id, warning: dropWarning(w, n.id) },
    })),
  ];
}

/**
 * The jobs under way and those to take next, the next boss to hunt, then what the done ones opened
 * and the beaten bosses gave away.
 */
export function leadRows(ctx: WastesContext, w: WastesWorld): JournalRow[] {
  const jobs = jobJournal(ctx, w);
  const next = nextRung(ctx, w);
  const site = next && ctx.crawl.sites.find((s) => s.id === next.site);
  const map = next && ctx.content.maps.find((m) => m.sites.some((s) => s.crawl === next.site));
  const hunt = next
    ? row('hunt', bossName(next), `at ${site?.name}`, [
        `At ${site?.name}, ${map?.name}.`,
        next.briefing,
      ])
    : row('hunt', 'The hunt', 'over', [ladderOf(ctx, w).climbed]);
  return [
    ...jobs.filter((n) => n.status !== 'Completed').map(jobRow),
    ...nextNotes(ctx, w).map(jobRow),
    hunt,
    ...jobs
      .filter((n) => n.status === 'Completed' && jobOf(ctx.jobs, n.id).reward.unlock)
      .map(jobRow),
    ...w.ladder.beaten.map((id) => {
      const rung = rungOf(ctx, id);
      return row(`intel-${id}`, bossName(rung), 'what they knew', [rung.intel]);
    }),
  ];
}

/** Every kind of foe met, how often met and beaten, and the numbers of those beaten. */
export const foeRows = (ctx: WastesContext, w: WastesWorld): JournalRow[] =>
  knownCwnFoes(ctx, w).map((f) =>
    row(f.key, f.name, `met ${f.met}, beaten ${f.beaten}`, [
      `Met ${f.met} ${f.met === 1 ? 'time' : 'times'}, beaten ${f.beaten}`,
      f.stats ?? 'Beat one to learn its numbers.',
    ]),
  );
