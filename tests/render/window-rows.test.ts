import { describe, expect, it } from 'vitest';
import { startFactions } from '../../src/game/factions/state.ts';
import { enterRegion } from '../../src/game/world/enter-region.ts';
import { progressOf } from '../../src/game/world/major-projects.ts';
import { freeCaptive } from '../../src/game/world/rescue.ts';
import type { World } from '../../src/game/world/types.ts';
import { factionViews } from '../../src/render/faction-view.ts';
import { serviceText } from '../../src/render/project-effect-text.ts';
import { projectsView } from '../../src/render/project-view.ts';
import { questDeadline } from '../../src/render/quest-view.ts';
import {
  factionRows,
  openQuests,
  projectRows,
  questRows,
  workingRows,
} from '../../src/render/window-rows.ts';
import { workingsView } from '../../src/render/working-view.ts';
import { data, encounter, member, world } from '../game/world/helpers.ts';

function inCinderhold(): World {
  const w = world();
  enterRegion(w, 'dark-lands', { col: 6, row: 12 });
  w.position = { col: 6, row: 12 };
  startFactions(w, data);
  return w;
}

describe('quest rows', () => {
  const taken = () => {
    const w = world();
    w.quests['bandit-camp'] = { status: 'active', step: 0, acceptedDay: 0 };
    w.quests.watchtower = { status: 'ready', step: 2, acceptedDay: 0 };
    w.quests.letters = { status: 'done', step: 1, acceptedDay: 0 };
    return w;
  };

  it('lists the open ones with where each stands, then the freed captives', () => {
    const w = taken();
    freeCaptive(w, data, 'merchant');
    expect(openQuests(w)).toEqual(['bandit-camp', 'watchtower']);
    const [camp, tower, merchant] = questRows(w, data);
    expect(camp?.line).toBe(
      `${camp?.name} · ${questDeadline(w, data, 'bandit-camp')?.toLowerCase() ?? 'under way'}`,
    );
    expect(camp).toMatchObject({ key: 'bandit-camp', drops: 'bandit-camp' });
    expect(camp?.course).toEqual({ col: 6, row: 12 });
    expect(tower?.line).toBe(`${tower?.name} · ready to hand in`);
    expect(tower?.status).toContain('for the reward');
    expect(merchant).toMatchObject({
      line: 'Escort a captured merchant · freed captive',
      status: 'Bring them to Scrapmarch: 60 crowns and 1 XP each.',
      course: { col: 20, row: 8 },
      drops: null,
    });
  });

  it('counts down the days of one with a deadline', () => {
    const w = world();
    const timed = data.content.quests.find((q) => q.deadlineDays !== undefined);
    const open = data.content.quests.find((q) => q.deadlineDays === undefined);
    if (!timed?.deadlineDays || !open) throw new Error('no such quests');
    expect(questDeadline(w, data, timed.id)).toBeNull();
    w.quests[timed.id] = { status: 'active', step: 0, acceptedDay: 0 };
    w.quests[open.id] = { status: 'active', step: 0, acceptedDay: 0 };
    w.day = timed.deadlineDays - 1;
    expect(questRows(w, data).map((r) => r.line)).toEqual([
      `${timed.name} · 1 day left`,
      `${open.name} · under way`,
    ]);
    w.day = timed.deadlineDays;
    expect(questRows(w, data)[0]?.line).toBe(`${timed.name} · last day`);
  });

  it('sets no course to the party’s own hex, or with something to settle first', () => {
    const w = taken();
    const course = () => questRows(w, data)[0]?.course;
    w.position = { col: 6, row: 12 };
    expect(course()).toBeNull();
    w.position = { col: 3, row: 8 };
    w.encounter = encounter([['thug-or-militia']]);
    expect(course()).toBeNull();
    w.encounter = null;
    w.coach = {} as World['coach'];
    expect(course()).toBeNull();
    w.coach = null;
    w.dungeon = {} as World['dungeon'];
    expect(course()).toBeNull();
  });
});

describe('project rows', () => {
  it('lists open projects, what can be founded, then those done', () => {
    const w = inCinderhold();
    w.majorProjects['secure-ash-road'] = { ...progressOf(w, 'secure-ash-road'), renown: 5 };
    w.majorProjects['wall-lanternfall'] = { ...progressOf(w, 'wall-lanternfall'), done: 1 };
    const view = projectsView(w, data);
    const rows = projectRows(view, data);
    const road = view.projects.find((p) => p.id === 'secure-ash-road');
    expect(rows.find((r) => r.key === 'secure-ash-road')).toMatchObject({
      line: `Secure the Ash Road · 5 of ${road?.difficulty} Renown`,
      project: road,
      found: null,
    });
    expect(rows.at(-1)).toMatchObject({ line: 'Wall Lanternfall · done' });
    const found = rows.filter((r) => r.found);
    expect(found.map((r) => r.line)).toEqual(view.foundable.map((f) => `Found ${f.name}`));
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]?.found?.opens).toBe(serviceText(data, found[0]?.found?.service as string));
    expect(rows.indexOf(found[0] as (typeof rows)[number])).toBe(
      view.projects.filter((p) => !p.done).length,
    );
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
});

describe('Working rows', () => {
  it('puts those begun first, in a line each, then those on offer', () => {
    const w = inCinderhold();
    const f = member(w, 'Fizzwick');
    const begun = (over: Partial<World['workings'][number]>) => ({
      working: 'watch-lamps',
      town: 'cinderhold',
      lead: f.id,
      daysLeft: 9,
      away: 0,
      done: null,
      ...over,
    });
    w.workings = [begun({}), begun({ done: 3 }), begun({ away: 31 })];
    const rows = workingRows(workingsView(w, data, 0));
    expect(rows.slice(0, 4).map((r) => r.line)).toEqual([
      'Watch-lamps, Cinderhold: Fizzwick, 9 days left',
      'Watch-lamps, Cinderhold: stands',
      'Watch-lamps, Cinderhold: Fizzwick, 9 days left (halted: its lead has been away over a month)',
      'Watch-lamps · trivial, 12 points',
    ]);
    expect(rows.slice(0, 4).map((r) => r.offer?.id ?? null)).toEqual([
      null,
      null,
      null,
      'watch-lamps',
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
});

describe('faction rows', () => {
  it('gives the standing in the line, and the rest in full', () => {
    const w = inCinderhold();
    const views = factionViews(w, data);
    const [warhost] = factionRows(views);
    expect(warhost?.line).toBe(`Grisk's Warhost · ${views[0]?.standing}`);
    expect(warhost?.text.slice(0, 3)).toEqual([views[0]?.standing, views[0]?.text, '']);
    expect(warhost?.text[3]).toContain("Grisk's Hold: Base of Influence (20 of 20), ");
  });
});
