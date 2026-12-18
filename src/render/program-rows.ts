// A Chrome operator's programs, where each is and where it can go, and what they could give to
// the crew (docs/rules-adaptation.md, Memory sticks, Crew transfers; vendor/cwn-srd/ 3.7.0,
// 4.3.1, 4.3.2). Pure.
import type { Operator, OperatorItem, WastesWorld } from '../data/schemas/cwn/index.ts';
import { deckOf, fileSlots } from '../game/cwn/hacking.ts';
import { present } from '../game/cwn/wastes/party.ts';
import { programs, writeRoom, writtenCount } from '../game/cwn/wastes/codesmith.ts';
import {
  atRig,
  onDeck,
  placeOf,
  RELOAD_MINUTES,
  stickSlots,
  transferBlock,
  type ProgramPlace,
} from '../game/cwn/wastes/storage.ts';
import type { Transfer } from '../game/cwn/wastes/transfers.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { goodsText, itemName } from './goods-view.ts';
import type { SheetRow } from './sheet-rows.ts';

const PLACES: Record<ProgramPlace, string> = {
  deck: 'on the deck',
  stick: 'on a memory stick',
  rig: 'in the rig library',
};
const MOVES: Record<ProgramPlace, readonly ProgramPlace[]> = {
  deck: ['rig', 'stick'],
  stick: ['deck', 'rig'],
  rig: ['deck', 'stick'],
};

const called = (ctx: WastesContext, id: string) => programs(ctx).find((p) => p.id === id);

/** What the deck and the memory sticks hold. */
export function codeRoom(ctx: WastesContext, w: WastesWorld, o: Operator) {
  const deck = deckOf(ctx.data, o);
  const used = o.loaded.length + fileSlots(w, o);
  const slots = stickSlots(o);
  return {
    deck: deck && { ...deck, used },
    stick: slots > 0 ? { used: o.onStick.length, slots } : null,
    full: { deck: !deck || used >= deck.memory, stick: o.onStick.length >= slots, rig: false },
  };
}

export interface ProgramMove {
  to: ProgramPlace;
  /** The button's words, and its name with the program in it. */
  text: string;
  name: string;
  full: boolean;
}

export interface ProgramRow extends SheetRow {
  id: string;
  kind: 'verb' | 'subject';
  moves: ProgramMove[];
  /** It can be dropped for good. */
  drops: boolean;
}

function moveTo(w: WastesWorld, from: ProgramPlace, to: ProgramPlace, program: string) {
  if (to === 'rig') return { text: 'To rig', name: `Return ${program} to rig` };
  if (to === 'stick') return { text: 'Offload', name: `Offload ${program}` };
  const verb = from === 'stick' ? 'Reload' : 'Load';
  if (!w.crawl) return { text: verb, name: `${verb} ${program}` };
  return {
    text: `${verb} · ${RELOAD_MINUTES} min`,
    name: `${verb} ${program} in ${RELOAD_MINUTES} minutes`,
  };
}

/** An operator's programs: on the deck, then on the sticks, then back at the rig. */
export function programRows(ctx: WastesContext, w: WastesWorld, o: Operator): ProgramRow[] {
  const blocked = transferBlock(w, o.id) !== null;
  const home = atRig(w);
  const { full, stick } = codeRoom(ctx, w, o);
  return (['deck', 'stick', 'rig'] as const).flatMap((place) =>
    o.programs
      .filter((p) => placeOf(ctx, o, p.id) === place)
      .map(({ id, kind, from }): ProgramRow => {
        const program = called(ctx, id);
        const name = program?.name ?? id;
        const stuck = blocked || (!home && place === 'rig');
        const open = MOVES[place].filter((to) =>
          to === 'stick' ? stick !== null : to === 'deck' || home,
        );
        const facts = [kind, ...(from === 'written' ? ['written'] : []), PLACES[place]].join(' · ');
        return {
          key: `program:${id}`,
          id,
          kind,
          name,
          line: `${name} · ${facts}`,
          text: [facts, ...(program ? [program.text] : [])],
          moves: stuck
            ? []
            : open.map((to) => ({ to, full: full[to], ...moveTo(w, place, to, name) })),
          drops: !blocked && home,
        };
      }),
  );
}

/** What to know before moving a program: what's kept up, what's full, and why none can move. */
export function programNotes(ctx: WastesContext, w: WastesWorld, o: Operator): string[] {
  const { deck, stick, full } = codeRoom(ctx, w, o);
  const files = fileSlots(w, o);
  const room = writeRoom(o);
  const written = writtenCount(o);
  const blocked = transferBlock(w, o.id);
  const notes = [
    room + written > 0 && `${written} of ${room} written programs kept up.`,
    files > 0 && `Paydata takes up ${files} ${files === 1 ? 'slot' : 'slots'}.`,
    blocked,
    !blocked &&
      full.deck &&
      deck &&
      'Deck full. Move a program off it before loading another or copying a file.',
    !blocked && !deck && o.programs.length > 0 && 'Programs load only onto a deck in use.',
    !blocked && !stick && 'Buy a memory stick at a trade post to offload programs in a site.',
    !blocked && stick && full.stick && 'Memory stick full. Free a slot before offloading.',
  ];
  return notes.filter((n): n is string => typeof n === 'string');
}

export interface GiveRow extends SheetRow {
  gives: Transfer;
  /** The button's words. */
  label: string;
}

/** What an operator could hand over: each thing they carry, then the programs in reach. */
export function giveRows(ctx: WastesContext, w: WastesWorld, o: Operator): GiveRow[] {
  const stacks = new Map<string, OperatorItem>();
  for (const item of o.inventory) {
    const key = [item.kind, item.id, item.serial].filter(Boolean).join(':');
    stacks.set(key, { ...item, quantity: item.quantity + (stacks.get(key)?.quantity ?? 0) });
  }
  const last = (item: OperatorItem): string[] => {
    if (item.quantity > 1) return [];
    if (item.kind === 'deck' && item.id === o.deck)
      return [`The deck will be unloaded. ${o.name} keeps the programs.`];
    if (item.kind === 'armor' && item.id === o.worn && item.serial === o.wornSerial)
      return [`${o.name} will take this off.`];
    return [];
  };
  const items = Array.from(stacks, ([key, item]): GiveRow => {
    const name = itemName(ctx, item);
    return {
      key,
      name,
      line: `${item.quantity > 1 ? `${item.quantity}× ` : ''}${name}`,
      text: [...last(item), ...goodsText(ctx, item.kind, item.id)],
      gives: { kind: item.kind, id: item.id, serial: item.serial },
      label: 'Give item',
    };
  });
  const code = programRows(ctx, w, o)
    .filter((p) => atRig(w) || onDeck(ctx, o, p.id) || o.onStick.includes(p.id))
    .map((p): GiveRow => {
      const slow = w.crawl && o.onStick.includes(p.id) ? ` · ${RELOAD_MINUTES} min` : '';
      return {
        key: p.key,
        name: p.name,
        line: p.line,
        text: [...p.text, 'It goes onto their deck in use.'],
        gives: { kind: 'program', id: p.id },
        label: `Move program${slow}`,
      };
    });
  return [...items, ...code];
}

/** Who here could take it; a program needs room on their deck. */
export function takers(ctx: WastesContext, w: WastesWorld, o: Operator, program: boolean) {
  return present(w)
    .filter((x) => x.id !== o.id)
    .map((x) => {
      const { deck } = codeRoom(ctx, w, x);
      const room = deck
        ? `${deck.name} · ${Math.max(0, deck.memory - deck.used)} free`
        : 'no active deck';
      return { id: x.id, name: x.name, label: program ? `${x.name} · ${room}` : x.name };
    });
}
