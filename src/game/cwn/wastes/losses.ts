// An operator lost, spirits too (docs/rules-adaptation.md, Chrome Wastes).
// Spirits: vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 6.2.3, gone when the summoner dies.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { livePicks } from './mod-crew.ts';
import { addLog } from './world.ts';

const without = <T>(r: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));
/** Drops the "operator:thing" keys kept for this operator. */
const withoutTheirs = <T>(r: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith(`${id}:`)));

/** Takes an operator out of the crew and out of every record kept for them. */
export function loseOperator(w: WastesWorld, id: string): void {
  w.crew = w.crew.filter((o) => o.id !== id);
  w.frail = w.frail.filter((f) => f.id !== id);
  w.levelUps = without(w.levelUps, id);
  w.infected = w.infected.filter((x) => x !== id);
  w.strain = without(w.strain, id);
  w.access = without(w.access, id);
  w.effort = without(w.effort, id);
  w.summonEffort = without(w.summonEffort, id);
  w.cyberCare = withoutTheirs(w.cyberCare, id);
  w.spellUses = withoutTheirs(w.spellUses, id);
  w.dronesFlown = w.dronesFlown.filter((d) => !d.startsWith(`${id}:`));
  w.stash.grimoires = w.stash.grimoires.map((g) => ({ ...g, studied: without(g.studied, id) }));
  w.stash.paydata = w.stash.paydata.map((p) =>
    p.holder === id ? { site: p.site, value: p.value } : p,
  );
  w.stash.magic = w.stash.magic.map((m) => (m.linked === id ? { ...m, linked: null } : m));
  w.spirits = w.spirits.filter((s) => s.summoner !== id);
  // Mod work on their gear goes with it; work on someone else's waits for another tech.
  const serials = w.crew.flatMap((o) => o.inventory.map((i) => i.serial));
  w.modProjects = w.modProjects.filter((p) => serials.includes(p.serial));
  w.modWork = livePicks(w, without(w.modWork, id));
  w.cyberdocMods = w.cyberdocMods.filter((x) => x !== id);
  if (w.net?.hacker === id) w.net = null;
  if (w.crawl?.hacker?.id === id) w.crawl.hacker = null;
}

/** After a loss: true when no one is left; a lone hacker left behind becomes the crew there. */
export function afterLoss(w: WastesWorld): boolean {
  if (w.crew.length === 0) {
    w.over = true;
    w.crawl = null;
    addLog(w, 'The crew is lost in the wastes.');
    return true;
  }
  const left = w.crawl?.hacker;
  if (w.crawl && left && w.crew.every((o) => o.id === left.id)) {
    Object.assign(w.crawl, { level: left.level, at: { ...left.at }, hacker: null });
    addLog(w, `${(w.crew[0] as WastesWorld['crew'][number]).name} is all that’s left of the crew.`);
  }
  return false;
}
