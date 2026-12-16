// An operator's hacking kit (vendor/cwn-srd/ 3.7.0 Cyberdecks, 4.1.2 Connecting, 4.1.3 Access,
// 4.3 Programs): the deck in use, how they link to it, their Access, and the programs loaded into
// the deck's Memory.
import type { CwnData, Cyberdeck, Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { baseAccess, CRANIAL_JACK, linkPenalty, type Link } from '../../rules/cwn/hacking.ts';
import type { HackKit } from './combat/types.ts';
import type { Result } from './advance.ts';
import { workingCyber } from './mod-effects.ts';
import type { ChromeRules } from './evaluate.ts';
import { operatorSheet } from './sheet.ts';
import { packs } from './wastes/party.ts';

export const VR_CROWN = 'vr-crown-cheap';

const no = (reason: string): Result => ({ ok: false, reason });
const carries = (o: Operator, kind: Operator['inventory'][number]['kind'], id: string) =>
  o.inventory.some((i) => i.kind === kind && i.id === id);

/** The deck the operator is using, if they still carry it. */
export function deckOf(data: CwnData, o: Operator): Cyberdeck | null {
  if (o.deck === null || !carries(o, 'deck', o.deck)) return null;
  return data.cyberdecks.find((d) => d.id === o.deck) ?? null;
}

/** 4.1.2: a Cranial Jack, else a VR crown at -1, else no way to jack in. */
export function linkOf(o: Operator): Link | null {
  if (workingCyber(o).includes(CRANIAL_JACK)) return 'cranial-jack';
  return carries(o, 'gear', VR_CROWN) ? 'vr-crown' : null;
}

/** 4.1.3: Int modifier + Program + the deck's Bonus Access; no deck, no Access. */
export function accessOf(data: CwnData, rules: ChromeRules, o: Operator): number {
  const deck = deckOf(data, o);
  if (!deck) return 0;
  return baseAccess(
    operatorSheet(data, rules, o).modifiers.int,
    o.skills.program ?? null,
    deck.access,
  );
}

/** 3.7.0: a copied file also occupies one unit of Memory. */
export function fileSlots(w: WastesWorld, o: Operator): number {
  return packs(w).flatMap((p) => p.paydata.filter((d) => d.holder === o.id)).length;
}

/** Puts a carried deck in use; what's loaded is trimmed to its Memory. */
export function useDeck(data: CwnData, o: Operator, id: string | null, files = 0): Result {
  if (id === null) return { ok: true, operator: { ...o, deck: null, loaded: [] } };
  const deck = data.cyberdecks.find((d) => d.id === id);
  if (!deck || !carries(o, 'deck', id)) return no('they don’t carry that deck');
  if (files > deck.memory) return no('the deck has too little Memory for the paydata');
  return {
    ok: true,
    operator: { ...o, deck: id, loaded: o.loaded.slice(0, deck.memory - files) },
  };
}

/** Loads owned programs into the deck, up to its Memory (Sam's call: free at the rig). */
export function loadPrograms(
  data: CwnData,
  o: Operator,
  ids: readonly string[],
  files = 0,
): Result {
  const deck = deckOf(data, o);
  if (!deck) return no('they have no deck in use');
  if (new Set(ids).size !== ids.length) return no('each program once');
  if (ids.some((id) => !o.programs.some((p) => p.id === id)))
    return no('they don’t own that program');
  const unloading = ids.length < o.loaded.length && ids.every((id) => o.loaded.includes(id));
  if (files && ids.length + files > deck.memory && !unloading)
    return no('the deck’s Memory is full including paydata');
  if (ids.length > deck.memory) return no(`the deck holds ${deck.memory} programs`);
  return {
    ok: true,
    operator: { ...o, loaded: [...ids], onStick: o.onStick.filter((p) => !ids.includes(p)) },
  };
}

/**
 * 4.2.2: what an operator hacks drones with in a fight: a deck in use, a link, the Drone Subject
 * loaded, and the Verbs loaded with it; wireless, so -2 on top of any link penalty (4.1.2).
 */
export function hackKit(data: CwnData, o: Operator, int: number): HackKit | null {
  const deck = deckOf(data, o);
  const link = linkOf(o);
  if (!deck || !link || !o.loaded.includes('drone')) return null;
  const verbs = Object.fromEntries(
    data['program-verbs']
      .filter((v) => o.loaded.includes(v.id) && v.targets.includes('device'))
      .map((v) => [v.id, { name: v.name, access: v.access, checkMod: v.checkMod ?? 0 }]),
  );
  return {
    cpu: deck.cpu,
    verbs,
    program: o.skills.program ?? null,
    int,
    penalty: linkPenalty(link, true),
    hacker: o.edges.includes('hacker'),
  };
}
