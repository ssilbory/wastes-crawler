// Quest progress (docs/rules-adaptation.md, Quests in Phase 6): each quest runs its steps in order,
// moved on by world events from the bus. Slay steps wait at a hex as a fixed encounter; scout steps
// are reached; deliver and escort steps end in a town. A deadline or an escort's death fails it.
import type { Objective, Quest, Site } from '../../data/schemas/index.ts';
import { hexKey } from '../../rules/hex.ts';
import type { Cell } from '../../rules/grid.ts';
import type { GameData } from '../character/context.ts';
import type { WorldEvent } from './bus.ts';
import { reinforced } from './clock.ts';
import { meetGroup } from './encounters.ts';
import { note } from './members.ts';
import { advance, expire, fail, type QuestProgress } from '../quests/core.ts';
import { removeNpc } from './npcs.ts';
import type { World } from './types.ts';
import { levelOf } from '../dungeon/levels.ts';
import { freeQuest } from './free-quests.ts';
import { settlementOf } from './siege-state.ts';

/** A settlement's name; a freeing step's town is always one (free-quests.ts). */
const townName = (data: GameData, town: string) =>
  (settlementOf(data, town) as NonNullable<ReturnType<typeof settlementOf>>).site.name;

export function questOf(data: GameData, id: string): Quest {
  // A quest to free a held settlement is built from its id (free-quests.ts).
  const q = data.content.quests.find((x) => x.id === id) ?? freeQuest(data, id);
  if (!q) throw new Error(`unknown quest ${id}`);
  return q;
}

/** The step a quest is on, or undefined once all are done. */
export function currentStep(w: World, data: GameData, id: string): Objective | undefined {
  const st = w.quests[id];
  return st ? questOf(data, id).objectives[st.step] : undefined;
}

const here = (w: World, o: Objective) =>
  (o.kind === 'slay' || o.kind === 'scout') &&
  !w.dungeon &&
  o.region === w.region &&
  hexKey(o.hex) === hexKey(w.position);

type Delve = Extract<Objective, { dungeon: string }>;

/** The party is on a delve step's level, and on its cell if it has one. */
const below = (w: World, o: Delve) => {
  const s = w.dungeon;
  if (`${s?.dungeon}/${s?.level}` !== `${o.dungeon}/${o.level}`) return false;
  const at = (s as NonNullable<typeof s>).at;
  return o.kind === 'reach' || (o.at.x === at.x && o.at.y === at.y);
};

const where = (data: GameData, o: { dungeon: string; level: string; at: Cell }) =>
  `${levelOf(data, o.dungeon, o.level).level.name} ${o.at.x},${o.at.y}`;

/** A slay step at the party's hex, or a guardian on its cell, springs its fixed encounter. */
function springSlay(w: World, data: GameData, id: string): void {
  const o = currentStep(w, data, id);
  if (w.encounter || !o) return;
  if (o.kind === 'slay' && here(w, o))
    meetGroup(w, data, o.enemies, 'hostile', null, id, `${o.text} The enemy is here.`);
  else if (o.kind === 'guardian' && below(w, o))
    meetGroup(
      w,
      data,
      reinforced(w, data, o.enemies, o.reinforce),
      'hostile',
      null,
      id,
      `${o.text} The guardian is here.`,
      where(data, o),
    );
}

export function giverName(data: GameData, q: Quest): string {
  // Content checks guarantee every quest's giver exists.
  return (data.content.missionGivers.find((g) => g.id === q.giver) as { name: string }).name;
}

/** Who pays for a finished quest: its payer, or else its giver. */
export const payerOf = (q: Quest): string => q.payer ?? q.giver;

export function payerName(data: GameData, q: Quest): string {
  // Content checks guarantee every quest's payer exists.
  return (data.content.missionGivers.find((g) => g.id === payerOf(q)) as { name: string }).name;
}

/** The town where a finished quest is paid for, with its region; content checks keep it real. */
export function payerTown(data: GameData, q: Quest): Site & { region: string } {
  const town = (data.content.missionGivers.find((g) => g.id === payerOf(q)) as { town: string })
    .town;
  return data.content.regions
    .flatMap((r) => r.sites.map((s) => ({ ...s, region: r.id })))
    .find((s) => s.id === town) as Site & { region: string };
}

/** Where to go for a finished quest's reward: "Old Hesk in Rubblegate (4,7)". */
export function payerPlace(data: GameData, q: Quest): string {
  const town = payerTown(data, q);
  return `${payerName(data, q)} in ${town.name} (${hexKey(town)})`;
}

/** Sends a quest's escort away. */
function dropEscort(w: World, id: string): void {
  for (const n of w.npcs.filter((x) => x.kind === 'escort' && x.type === id)) removeNpc(w, n.id);
}

/** What the shared quest code needs to move this game's quests along. */
export const questProgress = (data: GameData): QuestProgress<World, Quest> => ({
  quest: (id) => questOf(data, id),
  note,
  settle: () => false,
  payAt: (q) => payerPlace(data, q),
  stepBegun: (w, q) => springSlay(w, data, q.id),
  cleanUp: (w, q) => dropEscort(w, q.id),
});

/** Ends a quest as failed, sending any escort away. */
export function failQuest(w: World, data: GameData, id: string, why: string): void {
  fail(questProgress(data), w, id, why);
}

function onStep(w: World, data: GameData, id: string, e: WorldEvent): void {
  const host = questProgress(data);
  const o = currentStep(w, data, id) as Objective;
  switch (e.kind) {
    case 'hex-entered':
      if (o.kind === 'scout' && here(w, o)) advance(host, w, id);
      else springSlay(w, data, id);
      return;
    case 'town-entered':
      if ((o.kind === 'deliver' || o.kind === 'escort') && o.to === e.town) {
        if (o.kind === 'escort') dropEscort(w, id);
        advance(host, w, id);
      }
      return;
    case 'fight-won':
      if (e.quest === id && (o.kind === 'slay' || o.kind === 'guardian')) advance(host, w, id);
      // A slay held back while the fight ran (one encounter at a time) springs now, if the party
      // still stands at its hex.
      else springSlay(w, data, id);
      return;
    case 'level-entered':
      if (o.kind === 'reach' && below(w, o)) advance(host, w, id);
      return;
    case 'cell-entered':
      if (o.kind === 'retrieve' && below(w, o)) {
        note(w, `The party takes ${o.item}.`);
        advance(host, w, id);
      } else springSlay(w, data, id);
      return;
    case 'town-freed':
      if (o.kind !== 'free' || o.town !== e.town) return;
      if (e.party) advance(host, w, id);
      else failQuest(w, data, id, `${townName(data, o.town)} was freed without the party.`);
      return;
    case 'npc-died':
      if (e.npc.kind === 'escort' && e.npc.type === id)
        failQuest(w, data, id, `${e.npc.name} is lost.`);
      return;
    case 'day-passed':
      expire(host, w, id);
  }
}

/** Each quest's step number, to hand to itemsTaken after the party moves. */
export const questSteps = (w: World): Record<string, number> =>
  Object.fromEntries(Object.entries(w.quests).map(([id, st]) => [id, st.step]));

/** Quest items picked up since `before` (from questSteps), with each quest's name. */
export function itemsTaken(
  w: World,
  data: GameData,
  before: Record<string, number>,
): { quest: string; item: string }[] {
  return Object.entries(before).flatMap(([id, from]) => {
    const q = questOf(data, id);
    const o = q.objectives[from];
    const moved = (w.quests[id]?.step ?? from) > from;
    return o?.kind === 'retrieve' && moved ? [{ quest: q.name, item: o.item }] : [];
  });
}

/** The quests' bus listener: every active quest hears every event; deadlines stop once all steps are done. */
export function questListener(w: World, data: GameData, e: WorldEvent): void {
  for (const [id, st] of Object.entries(w.quests))
    if (st.status === 'active') onStep(w, data, id, e);
}
