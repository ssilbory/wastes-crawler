// Sam's calls, docs/rules-adaptation.md, Crew transfers. CWN 3.7.0 and 4.3.1–2
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt): move code without duplicating it.
import type { Operator, OperatorItem, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { spend } from '../crawl/hazards.ts';
import { transferBlock, stickInUse, RELOAD_MINUTES, onDeck } from './storage.ts';
import { deckOf, fileSlots, loadPrograms } from '../hacking.ts';
import { takeOne } from './inventory.ts';
import { writeRoom } from './codesmith.ts';
import { replaceOperator, type WastesContext } from './world.ts';

export type Transfer = Pick<OperatorItem, 'kind' | 'id'> | { kind: 'program'; id: string };

function moveProgram(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  from: Operator,
  to: Operator,
  id: string,
) {
  const program = from.programs.find((p) => p.id === id);
  if (!program) return 'No such program.';
  const onStick = from.onStick.includes(id);
  if (w.crawl && !onStick && !onDeck(ctx, from, id)) return 'That program is back at the rig.';
  if (to.programs.some((p) => p.id === id)) return `${to.name} already owns that program.`;
  if (!deckOf(ctx.data, to)) return `${to.name} needs a deck in use.`;
  if (
    program.from === 'written' &&
    to.programs.filter((p) => p.from === 'written').length >= writeRoom(to)
  )
    return `${to.name} can’t maintain another written program.`;
  const owner = { ...to, programs: [...to.programs, program] };
  const result = loadPrograms(ctx.data, owner, [...to.loaded, id], fileSlots(w, to));
  if (!result.ok) return result.reason;
  replaceOperator(w, from.id, {
    ...from,
    programs: from.programs.filter((p) => p.id !== id),
    onStick: from.onStick.filter((p) => p !== id),
    loaded: from.loaded.filter((p) => p !== id),
  });
  replaceOperator(w, to.id, result.operator);
  if (w.crawl && onStick) spend(ctx, w, rng, RELOAD_MINUTES);
  return null;
}

export function transfer(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  sender: string,
  recipient: string,
  item: Transfer,
): string | null {
  const stop = transferBlock(w, sender) ?? transferBlock(w, recipient);
  if (stop) return stop;
  const from = w.crew.find((o) => o.id === sender);
  const to = w.crew.find((o) => o.id === recipient);
  if (!from || !to || from === to) return 'Choose another crew member.';
  const { kind, id } = item;
  if (kind === 'program') return moveProgram(ctx, w, rng, from, to, id);

  const matches = (i: OperatorItem) => i.kind === kind && i.id === id;
  const carried = from.inventory.find(matches);
  if (!carried) return 'No such item.';
  if (stickInUse(from, carried)) return 'Empty a memory stick before giving it away.';
  const stack = to.inventory.find(matches);
  const inventory = stack
    ? to.inventory.map((i) => (i === stack ? { ...i, quantity: i.quantity + 1 } : i))
    : [...to.inventory, { kind, id, quantity: 1 }];
  replaceOperator(w, sender, takeOne(from, carried));
  replaceOperator(w, recipient, { ...to, inventory });
  return null;
}
