// The quest engine both games run on: taking a quest, moving it through its steps, and failing it.
// What differs between the games comes from a host; rewards and world events stay with each game.
import type { QuestCore, QuestState } from '../../data/schemas/index.ts';

/** The parts of a world the engine reads and writes. */
export interface QuestWorld {
  day: number;
  quests: Record<string, QuestState>;
}

export type QuestResult = { ok: true } | { ok: false; reason: string };

/** What a game supplies to move its quests along. */
export interface QuestProgress<W extends QuestWorld, Q extends QuestCore> {
  quest(id: string): Q;
  /** Writes a line in the world's log. */
  note(w: W, text: string): void;
  /** Pays a quest that needs no trip back to its payer, or returns false to leave it waiting. */
  settle(w: W, q: Q): boolean;
  /** Who pays for a finished quest, and where. */
  payAt(q: Q): string;
  /** Runs after a new step is noted, but not after the last is done. */
  stepBegun(w: W, q: Q): void;
  /** Undoes what `prepare` set up, before a failure is noted. */
  cleanUp(w: W, q: Q): void;
}

/** What a game supplies to offer its quests as well. */
export interface QuestHost<W extends QuestWorld, Q extends QuestCore> extends QuestProgress<W, Q> {
  words: { party: string; quest: string };
  /** The party's level, against a quest's minLevel. */
  level(w: W): number;
  /** Whether a quest that ended, done or failed, can be taken again. */
  again(q: Q, ended: QuestState): boolean;
  /** The game's own reason a quest can't be taken now, or null. */
  blocked(w: W, q: Q): string | null;
  /** Whether a quest not done still counts as done for those that wait on it; without this, never. */
  passed?(w: W, q: Q): boolean;
  /** The items handed over on accepting. */
  carries(q: Q): string[];
  /** Sets up a quest about to be taken, or says why it can't be. */
  prepare(w: W, q: Q): string | null;
}

/** What decides whether a quest can be taken now. */
export type QuestRules<W extends QuestWorld, Q extends QuestCore> = Pick<
  QuestHost<W, Q>,
  'words' | 'quest' | 'level' | 'again' | 'blocked' | 'passed'
>;

const no = (reason: string): QuestResult => ({ ok: false, reason });

/** A quest's state, or undefined if it was never taken or can be taken again. */
export function standing<W extends QuestWorld, Q extends QuestCore>(
  host: Pick<QuestHost<W, Q>, 'again'>,
  w: W,
  q: Q,
): QuestState | undefined {
  const st = w.quests[q.id];
  if (st?.status !== 'done' && st?.status !== 'failed') return st;
  return host.again(q, st) ? undefined : st;
}

/** The quests to finish before this one can be taken. */
export const unmetPrerequisites = <W extends QuestWorld, Q extends QuestCore>(
  host: Pick<QuestHost<W, Q>, 'quest' | 'passed'>,
  w: W,
  q: Q,
): Q[] =>
  q.prerequisites.quests
    .filter((id) => w.quests[id]?.status !== 'done')
    .map((id) => host.quest(id))
    .filter((p) => !host.passed?.(w, p));

/** Why a quest can't be taken now, or null if it can. */
export function cannotAccept<W extends QuestWorld, Q extends QuestCore>(
  host: QuestRules<W, Q>,
  w: W,
  q: Q,
): string | null {
  if (standing(host, w, q)) return 'Already taken.';
  const blocked = host.blocked(w, q);
  if (blocked) return blocked;
  const needed = unmetPrerequisites(host, w, q);
  if (needed.length > 0) return `First: ${needed.map((p) => p.name).join(', ')}.`;
  if (host.level(w) < q.prerequisites.minLevel)
    return `Needs a ${host.words.party} of level ${q.prerequisites.minLevel}.`;
  return null;
}

/** Takes a quest, if it can be taken. */
export function begin<W extends QuestWorld, Q extends QuestCore>(
  host: QuestHost<W, Q>,
  w: W,
  q: Q,
): QuestResult {
  const refused = cannotAccept(host, w, q) ?? host.prepare(w, q);
  if (refused) return no(refused);
  w.quests[q.id] = { status: 'active', step: 0, acceptedDay: w.day };
  const items = host.carries(q);
  host.note(
    w,
    `The ${host.words.party} takes on ${q.name}.${items.length > 0 ? ` They carry ${items.join(' and ')}.` : ''}`,
  );
  return { ok: true };
}

/** Finishes the step an active quest is on. */
export function advance<W extends QuestWorld, Q extends QuestCore>(
  host: QuestProgress<W, Q>,
  w: W,
  id: string,
): void {
  const st = w.quests[id] as QuestState;
  const q = host.quest(id);
  st.step += 1;
  const next = q.objectives[st.step];
  if (!next) {
    if (host.settle(w, q)) {
      st.status = 'done';
      return;
    }
    st.status = 'ready';
    host.note(w, `${q.name}: done. Return to ${host.payAt(q)} for the reward.`);
    return;
  }
  host.note(w, `${q.name}: ${next.text}`);
  host.stepBegun(w, q);
}

/** Ends a quest as failed. */
export function fail<W extends QuestWorld, Q extends QuestCore>(
  host: QuestProgress<W, Q>,
  w: W,
  id: string,
  why: string,
): void {
  const q = host.quest(id);
  (w.quests[id] as QuestState).status = 'failed';
  host.cleanUp(w, q);
  host.note(w, `${q.name} has failed: ${why}`);
}

/** Fails an active quest whose deadline has come. */
export function expire<W extends QuestWorld, Q extends QuestCore>(
  host: QuestProgress<W, Q>,
  w: W,
  id: string,
): void {
  const { deadlineDays } = host.quest(id);
  const { acceptedDay } = w.quests[id] as QuestState;
  if (deadlineDays !== undefined && w.day - acceptedDay >= deadlineDays)
    fail(host, w, id, 'time ran out.');
}

/** Gives up a quest under way. */
export function abandon<W extends QuestWorld, Q extends QuestCore>(
  host: QuestHost<W, Q>,
  w: W,
  id: string,
): QuestResult {
  const st = w.quests[id];
  if (st?.status !== 'active' && st?.status !== 'ready')
    return no(`That ${host.words.quest} is not under way.`);
  fail(host, w, id, 'abandoned.');
  return { ok: true };
}
