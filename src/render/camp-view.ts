// The Chrome camp panel in words (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp):
// each operator's jobs with the check and the odds of each, and what the night holds. Pure.
import type { CampJob, WastesWorld } from '../data/schemas/cwn/index.ts';
import {
  canWork,
  hasMedkit,
  JOB_CHECKS,
  jobBonus,
  jobDifficulty,
} from '../game/cwn/wastes/camp-checks.ts';
import { campJobs, patients } from '../game/cwn/wastes/camp-plan.ts';
import { lostRest } from '../game/cwn/wastes/day.ts';
import {
  canHelp,
  canLead,
  openProjects,
  type OpenProject,
} from '../game/cwn/wastes/mod-projects.ts';
import { present } from '../game/cwn/wastes/party.ts';
import { siteHere } from '../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { checkChance } from '../rules/cwn/camp.ts';

export interface CampOption {
  job: CampJob;
  /** The mod job's project, by its serial. */
  project?: string;
  label: string;
  /** The label's check and odds, or its mod, on their own, for where the label is cut off. */
  check?: string;
}

export interface CampRow {
  id: string;
  name: string;
  /** Downed operators only sleep. */
  canWork: boolean;
  options: CampOption[];
}

export interface CampView {
  rows: CampRow[];
  notes: string[];
}

const JOB_NAMES: Record<CampJob, string> = {
  sleep: 'Sleep',
  watch: 'Keep watch',
  rig: 'Work on the rig',
  scavenge: 'Scavenge nearby',
  patch: 'Patch up the crew',
  mod: 'Work on a mod',
};

const ATTRIBUTE: Record<'int' | 'dex' | 'wis', string> = { int: 'Int', dex: 'Dex', wis: 'Wis' };

const signed = (n: number) => (n < 0 ? `${n}` : `+${n}`);

/** "Work on the rig · Int/Fix +1, 58%"; the watch is opposed, so it has no odds. */
function jobOption(
  ctx: WastesContext,
  o: WastesWorld['crew'][number],
  job: Exclude<CampJob, 'mod'>,
  dc: number,
): CampOption {
  if (job === 'sleep') return { job, label: JOB_NAMES.sleep };
  const uses = JOB_CHECKS[job];
  const skill = uses.skill.charAt(0).toUpperCase() + uses.skill.slice(1);
  const attrs = uses.attributes.map((a) => ATTRIBUTE[a]).join(' or ');
  const bonus = jobBonus(ctx, o, job);
  const odds = job === 'watch' ? '' : `, ${Math.round(checkChance(bonus, dc) * 100)}%`;
  const kit = job === 'patch' && !hasMedkit(o) ? ' (no medkit)' : '';
  const check = `${attrs}/${skill} ${signed(bonus)}${odds}${kit}`;
  return { job, label: `${JOB_NAMES[job]} · ${check}`, check };
}

/** An option for each mod under way, to build it or, short of the skills, to help (2.8.2). */
function modOptions(o: WastesWorld['crew'][number], open: readonly OpenProject[]): CampOption[] {
  if (!canHelp(o)) return [];
  return open.map((p) => ({
    job: 'mod',
    project: p.project.serial,
    label: `${canLead(o, p) ? 'Work on' : 'Help with'} ${projectText(p)}`,
    check: p.mod.name,
  }));
}

/** "Customized for Ana's Rifle · 28 nights left". */
export const projectText = (p: OpenProject): string =>
  `${p.mod.name} for ${p.gear.owner}'s ${p.gear.target.item.name} · ${p.project.left} night${p.project.left > 1 ? 's' : ''} left`;

/** The panel's rows and notes for tonight. */
export function campView(ctx: WastesContext, w: WastesWorld): CampView {
  const dc = jobDifficulty(ctx, w);
  const open = openProjects(ctx, w);
  const here = present(w);
  const jobs = campJobs(w);
  const rows = here.map((o): CampRow => {
    const up = canWork(o);
    return {
      id: o.id,
      name: o.name,
      canWork: up,
      options: (up ? jobs : (['sleep'] as const)).flatMap((job) =>
        job === 'mod' ? modOptions(o, open) : [jobOption(ctx, o, job, dc)],
      ),
    };
  });
  const lost = lostRest(ctx, w);
  const hurt = patients(ctx, w)
    .sort((a, b) => b.maxHp - b.hp - (a.maxHp - a.hp))
    .map((p) => `${p.name} (${p.hp}/${p.maxHp})`);
  const site = siteHere(ctx, w);
  const alert = here.find((o) => canWork(o) && o.foci.some((f) => f.id === 'alert'));
  return {
    rows,
    notes: [
      `Jobs are checked against ${dc} out here.`,
      site
        ? `No foes come at the camp at ${site.name}.`
        : alert
          ? `Foes may come in the night, but ${alert.name} is Alert: the crew won't be caught unaware.`
          : 'Foes may come in the night: a watch may spot them before they strike.',
      ...(hurt.length > 0 ? [`Patching up goes to the most hurt first: ${hurt.join(', ')}.`] : []),
      ...(lost ? [`No one will rest tonight: ${lost}.`] : []),
    ],
  };
}
