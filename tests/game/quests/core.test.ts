import { describe, expect, it } from 'vitest';
import type { QuestCore, QuestState } from '../../../src/data/schemas/index.ts';
import {
  abandon,
  advance,
  begin,
  cannotAccept,
  expire,
  fail,
  standing,
  type QuestHost,
} from '../../../src/game/quests/core.ts';

interface FakeWorld {
  day: number;
  quests: Record<string, QuestState>;
  log: string[];
}

const quest = (id: string, over: Partial<QuestCore> = {}): QuestCore => ({
  id,
  name: `Job ${id}`,
  giver: 'fixer',
  summary: 'x',
  prerequisites: { quests: [], minLevel: 1 },
  objectives: [{ text: 'Go there.' }, { text: 'Come back.' }],
  reward: null,
  ...over,
});

const QUESTS = [
  quest('plain'),
  quest('timed', { deadlineDays: 3 }),
  quest('gated', { prerequisites: { quests: ['plain', 'timed'], minLevel: 4 } }),
];

/** A host whose hooks write to the log, so a test sees when each ran. */
const host = (
  over: Partial<QuestHost<FakeWorld, QuestCore>> = {},
): QuestHost<FakeWorld, QuestCore> => ({
  words: { party: 'crew', quest: 'job' },
  quest: (id) => QUESTS.find((q) => q.id === id) as QuestCore,
  note: (w, text) => w.log.push(text),
  settle: () => false,
  payAt: (q) => `${q.giver} at the bar`,
  stepBegun: (w, q) => w.log.push(`[begun ${q.id} step ${w.quests[q.id]?.step}]`),
  cleanUp: (w, q) => w.log.push(`[clean ${q.id} ${w.quests[q.id]?.status}]`),
  level: () => 1,
  again: () => false,
  blocked: () => null,
  carries: () => [],
  prepare: () => null,
  ...over,
});

const state = (status: QuestState['status'], step = 0): QuestState => ({
  status,
  step,
  acceptedDay: 2,
});
const world = (quests: Record<string, QuestState> = {}): FakeWorld => ({
  day: 2,
  quests,
  log: [],
});
const [plain, timed, gated] = QUESTS as [QuestCore, QuestCore, QuestCore];

describe('a quest’s standing', () => {
  it('is its saved state, whatever that is', () => {
    expect(standing(host(), world(), plain)).toBeUndefined();
    for (const s of ['active', 'ready', 'done', 'failed'] as const)
      expect(standing(host(), world({ plain: state(s) }), plain)?.status).toBe(s);
  });

  it('clears once over if the quest can be taken again', () => {
    const again = host({ again: () => true });
    expect(standing(again, world({ plain: state('active') }), plain)?.status).toBe('active');
    expect(standing(again, world({ plain: state('ready') }), plain)?.status).toBe('ready');
    expect(standing(again, world({ plain: state('done') }), plain)).toBeUndefined();
    expect(standing(again, world({ plain: state('failed') }), plain)).toBeUndefined();
    const retry = host({ again: (_, ended) => ended.status === 'failed' });
    expect(standing(retry, world({ plain: state('done') }), plain)?.status).toBe('done');
    expect(standing(retry, world({ plain: state('failed') }), plain)).toBeUndefined();
  });
});

describe('taking a quest', () => {
  it('checks taken, then the host’s block, then prerequisites, then level', () => {
    const blocking = host({ blocked: () => 'Not now.' });
    const w = world({ gated: state('failed'), timed: state('active') });
    expect(cannotAccept(blocking, w, gated)).toBe('Already taken.');
    delete w.quests.gated;
    expect(cannotAccept(blocking, w, gated)).toBe('Not now.');
    expect(cannotAccept(host(), w, gated)).toBe('First: Job plain, Job timed.');
    w.quests = { plain: state('done'), timed: state('done') };
    expect(cannotAccept(host(), w, gated)).toBe('Needs a crew of level 4.');
    expect(cannotAccept(host({ level: () => 4 }), w, gated)).toBeNull();
  });

  it('waits only for quests done, unless the host passes others', () => {
    const w = world({ plain: state('ready'), timed: state('failed') });
    expect(cannotAccept(host(), w, gated)).toBe('First: Job plain, Job timed.');
    const passing = host({ passed: (_, q) => q.id === 'plain', level: () => 4 });
    expect(cannotAccept(passing, w, gated)).toBe('First: Job timed.');
    w.quests.timed = state('done');
    expect(cannotAccept(passing, w, gated)).toBeNull();
  });

  it('starts at the first step, on the day taken', () => {
    const w = world();
    expect(begin(host(), w, plain)).toEqual({ ok: true });
    expect(w.quests).toEqual({ plain: { status: 'active', step: 0, acceptedDay: 2 } });
    expect(w.log).toEqual(['The crew takes on Job plain.']);
  });

  it('names what is carried', () => {
    const w = world();
    begin(host({ carries: () => ['a crate', 'a case'] }), w, plain);
    expect(w.log).toEqual(['The crew takes on Job plain. They carry a crate and a case.']);
  });

  it('prepares before the quest is saved, and only if it can be taken', () => {
    const seen: (QuestState | undefined)[] = [];
    const preparing = host({
      prepare: (w, q) => {
        seen.push(w.quests[q.id]);
        return null;
      },
    });
    const w = world();
    expect(begin(preparing, w, plain).ok).toBe(true);
    expect(begin(preparing, w, plain)).toEqual({ ok: false, reason: 'Already taken.' });
    expect(seen).toEqual([undefined]);
  });

  it('changes nothing when preparing refuses', () => {
    const w = world();
    expect(begin(host({ prepare: () => 'No room.' }), w, plain)).toEqual({
      ok: false,
      reason: 'No room.',
    });
    expect(w).toEqual(world());
  });
});

describe('moving a quest along', () => {
  it('notes the next step before it begins, and begins nothing after the last', () => {
    const w = world({ plain: state('active') });
    advance(host(), w, 'plain');
    expect(w.quests.plain).toEqual(state('active', 1));
    expect(w.log).toEqual(['Job plain: Come back.', '[begun plain step 1]']);
    w.log = [];
    advance(host(), w, 'plain');
    expect(w.quests.plain).toEqual(state('ready', 2));
    expect(w.log).toEqual(['Job plain: done. Return to fixer at the bar for the reward.']);
  });
});

describe('settling a quest', () => {
  it('is done at once when the host pays it, with no trip back to the payer', () => {
    const w = world({ plain: state('active', 1) });
    const paying = host({ settle: (x, q) => x.log.push(`[paid ${q.id}]`) > 0 });
    advance(paying, w, 'plain');
    expect(w.quests.plain).toEqual(state('done', 2));
    expect(w.log).toEqual(['[paid plain]']);
  });
});

describe('losing a quest', () => {
  it('cleans up before the failure is noted', () => {
    const w = world({ plain: state('active', 1) });
    fail(host(), w, 'plain', 'the fixer is dead.');
    expect(w.quests.plain).toEqual(state('failed', 1));
    expect(w.log).toEqual(['[clean plain failed]', 'Job plain has failed: the fixer is dead.']);
  });

  it('runs out of time on the deadline day, and never without one', () => {
    const w = world({ plain: state('active'), timed: state('active') });
    w.day = 4;
    expire(host(), w, timed.id);
    expect(w.quests.timed?.status).toBe('active');
    w.day = 5;
    expire(host(), w, timed.id);
    expire(host(), w, plain.id);
    expect(w.quests.timed?.status).toBe('failed');
    expect(w.quests.plain?.status).toBe('active');
    expect(w.log).toEqual(['[clean timed failed]', 'Job timed has failed: time ran out.']);
  });

  it('is given up only while under way', () => {
    for (const s of ['active', 'ready'] as const) {
      const w = world({ plain: state(s) });
      expect(abandon(host(), w, 'plain')).toEqual({ ok: true });
      expect(w.quests.plain?.status).toBe('failed');
      expect(w.log.at(-1)).toBe('Job plain has failed: abandoned.');
    }
    const refused = { ok: false, reason: 'That job is not under way.' };
    for (const w of [world(), world({ plain: state('done') }), world({ plain: state('failed') })]) {
      const before = structuredClone(w);
      expect(abandon(host(), w, 'plain')).toEqual(refused);
      expect(w).toEqual(before);
    }
  });
});
