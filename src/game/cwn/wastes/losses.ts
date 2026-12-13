// An operator lost to the crew, dead or turned (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes): everything the world keeps for them goes with them, their spirits too (vendor/cwn-srd/
// 6.2.3: "Spirits are dispelled instantly if the summoner dies"), and the crew may be lost with them.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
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
  w.spirits = w.spirits.filter((s) => s.summoner !== id);
  if (w.net?.hacker === id) w.net = null;
  if (w.crawl?.hacker?.id === id) w.crawl.hacker = null;
}

/**
 * After a loss: with no one left the crew is lost and the game is over (true). A hacker left
 * behind, jacked in, who is all that's left becomes the crew where they sit.
 */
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
