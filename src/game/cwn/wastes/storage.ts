// Sam's calls, docs/rules-adaptation.md, Memory sticks.
// vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 3.7.0: loading from a chip takes 15 minutes.
import { memoryStick } from '../../../data/memory-stick.ts';
import type { Operator, OperatorItem, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { spend } from '../crawl/hazards.ts';
import { deckOf, fileSlots, loadPrograms } from '../hacking.ts';
import { elsewhere, onFoot } from './party.ts';
import { replaceOperator, type WastesContext } from './world.ts';

export const RELOAD_MINUTES = 15;
const isStick = (i: OperatorItem) => i.kind === 'gear' && i.id === memoryStick.id;

export function stickSlots(o: Operator): number {
  return o.inventory.filter(isStick).reduce((sum, i) => sum + i.quantity * memoryStick.slots, 0);
}

export function stickInUse(o: Operator, item: OperatorItem): boolean {
  return isStick(item) && o.onStick.length > stickSlots(o) - memoryStick.slots;
}

export function transferBlock(w: WastesWorld, id: string): string | null {
  if (w.over) return 'The game is over.';
  if (w.encounter || w.crawl?.fight) return 'Finish the encounter first.';
  if (w.net?.hacker === id) return 'Jack out before transferring gear or programs.';
  if (w.crawl?.hacker?.id === id) return 'Return to the crew first.';
  const gone = elsewhere(w, id);
  return gone && `${gone}.`;
}

/** Whether the rig, and the program library in it, is in reach. */
export const atRig = (w: WastesWorld): boolean => !w.crawl && !onFoot(w);

export type ProgramPlace = 'stick' | 'deck' | 'rig';

const ALREADY: Record<ProgramPlace, string> = {
  stick: 'Already on a stick.',
  deck: 'Already on the deck.',
  rig: 'Already in the rig library.',
};

export function onDeck(ctx: WastesContext, o: Operator, id: string): boolean {
  return o.loaded.includes(id) && deckOf(ctx.data, o) !== null;
}

export function placeOf(ctx: WastesContext, o: Operator, id: string): ProgramPlace {
  if (o.onStick.includes(id)) return 'stick';
  return onDeck(ctx, o, id) ? 'deck' : 'rig';
}

/** Moves an owned program between the deck, the memory sticks, and the rig's library. */
export function moveCode(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  operator: string,
  id: string,
  destination: ProgramPlace,
): string | null {
  const stop = transferBlock(w, operator);
  if (stop) return stop;
  const o = w.crew.find((x) => x.id === operator);
  if (!o?.programs.some((p) => p.id === id)) return 'No such program.';
  const from = placeOf(ctx, o, id);
  if (from === destination) return ALREADY[destination];
  if (!atRig(w) && from === 'rig') return 'That program is back at the rig.';
  if (!atRig(w) && destination === 'rig') return 'Return to the rig first.';
  if (destination === 'deck') {
    const result = loadPrograms(ctx.data, o, [...o.loaded, id], fileSlots(w, o));
    if (!result.ok) return result.reason;
    replaceOperator(w, operator, result.operator);
    if (w.crawl) spend(ctx, w, rng, RELOAD_MINUTES);
    return null;
  }
  if (destination === 'stick' && o.onStick.length >= stickSlots(o))
    return 'No free memory stick slots.';
  const onStick = o.onStick.filter((p) => p !== id);
  replaceOperator(w, operator, {
    ...o,
    loaded: o.loaded.filter((p) => p !== id),
    onStick: destination === 'stick' ? [...onStick, id] : onStick,
  });
  return null;
}
