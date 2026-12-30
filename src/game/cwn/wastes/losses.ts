// An operator lost, spirits too (docs/rules-adaptation.md, Chrome Wastes).
// Spirits: vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 6.2.3, gone when the summoner dies.
import type { Away, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { livePicks } from './mod-crew.ts';
import { unseat } from './fleet.ts';
import { packs, party, partyGuards, partyVehicle } from './party.ts';
import { removePassenger } from './passengers.ts';
import { addLog } from './world.ts';

export const without = <T>(r: Record<string, T>, id: string): Record<string, T> =>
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
  for (const p of packs(w)) {
    p.grimoires = p.grimoires.map((g) => ({ ...g, studied: without(g.studied, id) }));
    p.paydata = p.paydata.map((d) => (d.holder === id ? { site: d.site, value: d.value } : d));
    p.magic = p.magic.map((m) => (m.linked === id ? { ...m, linked: null } : m));
  }
  if (w.away) w.away.stayed = w.away.stayed.filter((x) => x !== id);
  unseat(w, id);
  w.spirits = w.spirits.filter((s) => s.summoner !== id);
  // Mod work on their gear goes with it; work on someone else's waits for another tech.
  const serials = w.crew.flatMap((o) => o.inventory.map((i) => i.serial));
  w.modProjects = w.modProjects.filter((p) => serials.includes(p.serial));
  w.modWork = livePicks(w, without(w.modWork, id));
  w.cyberdocMods = w.cyberdocMods.filter((x) => x !== id);
  if (w.net?.hacker === id) w.net = null;
  if (w.crawl?.hacker?.id === id) w.crawl.hacker = null;
}

/** Foes at the rig become the encounter of the crew there, once it is the only group. */
export function faceRigFoes(w: WastesWorld, away: Away): void {
  w.encounter = away.rigEncounter;
  delete w.encounter?.group;
}

/**
 * The party is dead or carried home, and play goes on from the rig, with any foes there. What the
 * party carried is lost, but for the survivors' linked items and the files on their decks.
 */
export function playFromRig(w: WastesWorld, away: Away): void {
  const { finds } = away;
  const linked = finds.magic.filter((m) => m.linked !== null);
  const held = finds.paydata.filter((d) => d.holder !== undefined);
  // Guards come in with the survivors, and are gone if there are none.
  const survivors = party(w);
  const gone = survivors.length === 0 ? partyGuards(w) : [];
  for (const g of gone) removePassenger(w, g.id);
  if (gone.length > 0) addLog(w, `Gone with the party: ${gone.map((g) => g.name).join(', ')}.`);
  w.handover = {
    brought: [...survivors, ...partyGuards(w)].map((o) => o.name),
    guardsLost: gone.map((g) => g.name),
    bullets: away.bullets,
    scrap: finds.scrap,
    fuel: away.fuel,
    components: finds.components,
    supplies: finds.supplies,
    remoteLinks: finds.remoteLinks,
    implants: finds.implants.length,
    magic: finds.magic.length - linked.length,
    grimoires: finds.grimoires.length,
    parts: finds.parts.length,
    paydata: finds.paydata.length - held.length,
    cargo: finds.cargo.map((c) => c.item),
    vehicle: partyVehicle(w)?.model ?? null,
  };
  // A party beaten or lost out in a kept vehicle loses it (Kept vehicles).
  w.fleet = w.fleet.filter((v) => v.uid !== away.vehicle);
  w.stash.magic = [...w.stash.magic, ...linked];
  w.stash.paydata = [...w.stash.paydata, ...held];
  w.away = null;
  w.crawl = null;
  w.net = null;
  w.position = { ...away.rigAt };
  faceRigFoes(w, away);
  const cargo = finds.cargo.map((c) => c.item).join(' and ');
  addLog(
    w,
    `What the party carried is lost${cargo && `, with ${cargo}`}. Play goes on at the rig.`,
  );
}

/**
 * After a loss: true when no one is left. A party with no one left hands play to those at the rig,
 * and a lone hacker left behind becomes the party there.
 */
export function afterLoss(w: WastesWorld): boolean {
  if (w.crew.length === 0) {
    w.over = true;
    w.crawl = null;
    addLog(w, 'The crew is lost in the wastes.');
    return true;
  }
  const walking = party(w);
  if (w.away && walking.length === 0) {
    playFromRig(w, w.away);
    return false;
  }
  const left = w.crawl?.hacker;
  if (w.crawl && left && walking.every((o) => o.id === left.id)) {
    Object.assign(w.crawl, { level: left.level, at: { ...left.at }, hacker: null });
    const { name } = walking[0] as Operator;
    addLog(w, `${name} is all that’s left of the ${w.away ? 'party' : 'crew'}.`);
  }
  return false;
}
