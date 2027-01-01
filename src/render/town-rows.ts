// What a town's stable, mission givers, coaches and arena offer, a row each (docs/rules-adaptation.md,
// Mounts; Quests; Coach routes; The arena). Pure.
import type { MissionGiver, Quest } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { arenaCard } from '../game/world/arena.ts';
import { fareListed, routesFrom } from '../game/world/coach.ts';
import { mountPrice } from '../game/world/mounts.ts';
import { monsterOf } from '../game/world/npcs.ts';
import { cannotAccept, giversHere, questBoard, standing } from '../game/world/quest-board.ts';
import { priceHere, townHere } from '../game/world/town-prices.ts';
import type { World } from '../game/world/types.ts';
import { questStatus, rewardText } from './quest-view.ts';
import { sealOpen } from './setting-view.ts';
import { crowns } from './town-view.ts';
import type { WindowRow } from './window-rows.ts';

/** A row, what it says in full, a line of text each, and what it costs. */
export interface OfferRow extends WindowRow {
  text: string[];
  price: number;
}

const ROLES = {
  riding: 'Riding mount: carries gear, stays out of fights',
  war: 'War mount: fights beside its rider in overland fights',
  pack: 'Pack beast: takes an NPC slot and goes underground',
} as const;

/** The market's mounts; its key is the kind's id. */
export const mountOffers = (w: World, data: GameData): OfferRow[] =>
  data.content.mountRules.mounts.map((t) => {
    const { name } = monsterOf(data, t.monster);
    const price = mountPrice(w, data, t.id);
    const small = t.role !== 'pack' && !t.riderSizes.includes('standard');
    return {
      key: t.id,
      name,
      line: `${name} · ${crowns(price)}${small ? ' · small riders only' : ''}`,
      text: [
        ROLES[t.role],
        t.role === 'pack'
          ? `carries ${t.loadUnridden}`
          : `carries ${t.loadRidden} ridden, ${t.loadUnridden} unridden`,
        ...(small ? ['small riders only'] : []),
      ],
      price,
    };
  });

/** The coaches out of town; its key is the route's id. */
export const coachRows = (w: World, data: GameData): OfferRow[] =>
  routesFrom(w, data, townHere(w, data).id).map(({ route, to }) => ({
    key: route.id,
    name: `To ${to.name}`,
    line: `To ${to.name} · ${crowns(route.fare)} a passenger`,
    text: [`${crowns(route.fare)} a passenger`],
    price: priceHere(w, data, fareListed(w, data, route.id)),
  }));

/** The arena's card; its key is the bout's id. */
export const boutRows = (w: World, data: GameData): OfferRow[] =>
  arenaCard(w, data).map((b) => {
    const price = priceHere(w, data, b.fee);
    const terms = b.toTheDeath ? 'to the death' : 'to yield';
    return {
      key: b.id,
      name: b.name,
      line: `${b.name} · ${terms} · prize ${crowns(b.prize)}`,
      text: [`fee ${crowns(price)}, prize ${crowns(b.prize)} · ${terms}`],
      price,
    };
  });

/** One thing a mission giver has for the party; `quest` is null for the Seal, or no work at all. */
export interface BoardRow extends WindowRow {
  giver: MissionGiver;
  quest: Quest | null;
  /** The Seal of Command waits for the party's choice. */
  seal: boolean;
  /** Free to take on, or ready to be paid for. */
  state: 'open' | 'ready' | null;
  text: string[];
}

/** Every quest in town by who gives it, and the Seal when its fate is the party's to settle. */
export function boardRows(w: World, data: GameData): BoardRow[] {
  const town = townHere(w, data);
  return giversHere(w, data).flatMap((giver) => {
    const none = { giver, quest: null, seal: false, state: null, text: [] };
    const quests = questBoard(w, data, giver.id).map((q) => questRow(w, data, giver, q));
    const seal = sealOpen(w, data, giver.id, town.id);
    return [
      ...(seal
        ? [
            {
              ...none,
              key: 'seal',
              name: 'The Seal of Command',
              line: `The Seal of Command · ${giver.name} · to settle`,
              seal,
              text: [
                'The warlord is dead, and the party holds the Seal of Command. What becomes of it?',
              ],
            },
          ]
        : []),
      ...quests,
      ...(seal || quests.length > 0
        ? []
        : [{ ...none, key: giver.id, name: giver.name, line: `${giver.name} · no work now` }]),
    ];
  });
}

const STANDING = { active: 'taken on', ready: 'done: reward due', done: 'done', failed: 'failed' };

function questRow(w: World, data: GameData, giver: MissionGiver, q: Quest): BoardRow {
  const st = standing(w, q);
  const blocked = cannotAccept(w, data, q);
  const days = q.deadlineDays === undefined ? '' : ` · ${q.deadlineDays} days to finish`;
  const note = st ? questStatus(w, data, q.id) : blocked;
  const mark = st ? STANDING[st.status] : blocked ? 'not yet' : 'new';
  return {
    key: q.id,
    name: q.name,
    line: `${q.name} · ${giver.name} · ${mark}`,
    giver,
    quest: q,
    seal: false,
    state: st ? (st.status === 'ready' ? 'ready' : null) : blocked ? null : 'open',
    text: [
      q.summary,
      `Reward: ${rewardText(q, w.hardcore.noQuestXp)}${days}`,
      ...(note ? [note] : []),
    ],
  };
}
