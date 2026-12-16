// A quiet night's jobs at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp):
// Int/Fix on the rig, Wis/Survive scavenging, Int or Dex/Heal first aid with a medkit, and mods
// (mod-projects.ts) (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.0, 2.5.4, 3.9.1).
import type { CampJob, CampPlan, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { siteHere } from './sites.ts';
import { failedBy, scavengeFind } from '../../../rules/cwn/camp.ts';
import { cwnFirstAid } from '../../../rules/cwn/injury.ts';
import type { Rng } from '../../../rules/rng.ts';
import { canWork, hasMedkit, jobCheck, jobDifficulty } from './camp-checks.ts';
import { patients } from './camp-plan.ts';
import { pickEncounter } from './meetings.ts';
import { storeFuel } from './fuel.ts';
import { modNight } from './mod-projects.ts';
import { gain, party } from './party.ts';
import type { RigWork } from './repairs.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

/** What the night's work leaves for the morning: the rig work, and an encounter drawn. */
export interface NightWork {
  rigWork: RigWork | undefined;
  encounter: number | null;
}

const workers = (w: WastesWorld, plan: CampPlan, job: CampJob): Operator[] =>
  party(w).filter((o) => plan[o.id] === job && canWork(o));

/** Any success on the rig doubles the night's repair and field-fixes a wrecked rig (3.9.1). */
function rigJob(ctx: WastesContext, w: WastesWorld, rng: Rng, plan: CampPlan, dc: number) {
  let work: RigWork | undefined;
  for (const o of workers(w, plan, 'rig')) {
    const score = jobCheck(ctx, o, 'rig', rng);
    const ok = score >= dc;
    addLog(
      w,
      `${o.name} works on the rig (${score} vs ${dc}): ${ok ? 'the repairs go twice as far' : 'no headway'}.`,
    );
    if (ok) work = { times: 2, fieldFix: true };
  }
  return work;
}

/** Scrap, fuel on a high roll, or, failed badly off a site, the first encounter drawn. */
function scavengeJob(ctx: WastesContext, w: WastesWorld, rng: Rng, plan: CampPlan, dc: number) {
  let encounter: number | null = null;
  const safe = siteHere(ctx, w) !== null;
  for (const o of workers(w, plan, 'scavenge')) {
    const score = jobCheck(ctx, o, 'scavenge', rng);
    const found = scavengeFind(rng, score, dc, ctx.content.camp);
    const at = `${o.name} scavenges (${score} vs ${dc})`;
    if (found.scrap > 0) {
      gain(w, 'scrap', found.scrap);
      const fuel = storeFuel(ctx, w, found.fuel, 'fuel');
      addLog(w, `${at}: ${found.scrap} scrap${fuel > 0 ? ` and ${fuel} fuel` : ''}.`);
    } else if (!safe && encounter === null && failedBy(score, dc) >= ctx.content.camp.failBy) {
      encounter = pickEncounter(ctx, w, rng);
      addLog(w, `${at} and draws attention.`);
    } else addLog(w, `${at}: nothing worth taking.`);
  }
  return encounter;
}

/** 2.5.4: first aid for the most hurt, a point of System Strain each, from a medic with a medkit. */
function patchJob(ctx: WastesContext, w: WastesWorld, rng: Rng, plan: CampPlan, dc: number) {
  for (const o of workers(w, plan, 'patch')) {
    if (!hasMedkit(o)) {
      addLog(w, `${o.name} has no medkit to patch anyone up with.`);
      continue;
    }
    const target = patients(ctx, w).reduce<Operator | null>(
      (top, p) => (top && top.maxHp - top.hp >= p.maxHp - p.hp ? top : p),
      null,
    );
    if (!target) continue;
    const score = jobCheck(ctx, o, 'patch', rng);
    if (score < dc) {
      addLog(w, `${o.name} can't do much for ${target.name} (${score} vs ${dc}).`);
      continue;
    }
    const healed = Math.min(target.maxHp - target.hp, cwnFirstAid(rng, o.skills.heal ?? null));
    replaceOperator(w, target.id, (x) => ({ ...x, hp: x.hp + healed }));
    w.strain[target.id] = (w.strain[target.id] ?? 0) + 1;
    addLog(w, `${o.name} patches up ${target.name} (${score} vs ${dc}): ${healed} HP.`);
  }
}

/** The night's jobs, in order: the rig, scavenging, first aid, then mods. */
export function nightJobs(ctx: WastesContext, w: WastesWorld, rng: Rng, plan: CampPlan): NightWork {
  const dc = jobDifficulty(ctx, w);
  const rigWork = rigJob(ctx, w, rng, plan, dc);
  const encounter = scavengeJob(ctx, w, rng, plan, dc);
  patchJob(ctx, w, rng, plan, dc);
  modNight(ctx, w, workers(w, plan, 'mod'));
  return { rigWork, encounter };
}
