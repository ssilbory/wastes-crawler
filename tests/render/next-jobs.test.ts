import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { stockSeats } from '../../src/game/cwn/wastes/rig-design.ts';
import { hexTip } from '../../src/render/map-tip.ts';
import { knownBounds } from '../../src/render/map-zoom.ts';
import { nextNotes, nextPlaces } from '../../src/render/next-jobs.ts';
import { wastesHexInfo } from '../../src/render/wastes-info.ts';
import { wastesCells } from '../../src/render/wastes-view.ts';
import { at, crew, done, withJob } from '../game/cwn/jobs/helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';
import { crewOf } from '../game/cwn/wastes/passenger-helpers.ts';

describe('the next jobs in Leads', () => {
  it('say who gives each and where, with a course to them', () => {
    expect(nextNotes(ctx, done(crew(), 'transit-records'))).toEqual([
      {
        id: 'job-razor',
        name: 'Razor Kane',
        status: 'Not taken yet',
        text: 'See Dez Marchetti about it.',
        where: 'Rustwater · The City Edge (14,12)',
        course: { col: 14, row: 12 },
      },
    ]);
  });

  it('give no course to another map, or to where the rig stands', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    w.ladder.beaten = ['razor'];
    expect(nextNotes(ctx, w).map((n) => [n.where, n.course])).toEqual([
      ['Cul-de-Sac Seven · The Dead Suburbs (8,7)', null],
      ['Rustwater · The City Edge (14,12)', null],
      ['Sawtooth Market · The City Edge (20,4)', { col: 20, row: 4 }],
    ]);
  });

  it('say the crew level one needs', () => {
    const c = withJob({ prerequisites: { quests: ['transit-records'], minLevel: 3 } });
    expect(nextNotes(c, done(crew(c), 'transit-records')).at(-1)?.text).toBe(
      'See Sergeant Imani Cole about it. It needs a crew of level 3.',
    );
  });

  it('say why an escort can’t board: the rig is elsewhere, here but parked, or full', () => {
    const midwife = (w: WastesWorld) =>
      nextNotes(ctx, w).find((n) => n.id === 'escort-midwife') as { text: string };
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    expect(midwife(w).text).toBe('See Old Pilar about it.');
    expect(leaveRig(ctx, w, { stay: [] })).toBeNull();
    expect(midwife(w).text).toBe(
      'See Old Pilar about it. The rig is parked here: get back in first.',
    );
    at(w, 'sawtooth-market');
    expect(midwife(w).text).toBe(
      'See Old Pilar about it. The rig is parked at 14,12: go back to it first.',
    );
    const full = done(crewOf(stockSeats(ctx)), 'transit-records', 'job-razor');
    expect(midwife(full).text).toMatch(/^See Old Pilar about it\. Make room in the rig for .*\.$/);
  });

  it('set a course from where the party is on foot, not from the rig', () => {
    const w = at(done(crew(), 'transit-records'), 'sawtooth-market');
    expect(leaveRig(ctx, w, { stay: ['b'] })).toBeNull();
    const course = () => nextNotes(ctx, w).find((n) => n.id === 'job-razor')?.course;
    expect(course()).toEqual({ col: 14, row: 12 });
    at(w, 'rustwater');
    expect(course()).toBeNull();
  });
});

describe('the next jobs on the map', () => {
  it('mark their givers’ settlements on this map alone, two jobs at one together', () => {
    const c = withJob({
      giver: 'dez-marchetti',
      prerequisites: { quests: ['job-razor'], minLevel: 1 },
    });
    const w = done(crew(c), 'transit-records', 'job-razor');
    w.ladder.beaten = ['razor'];
    expect(nextPlaces(c, w)).toEqual(
      new Map([
        ['14,12', 'New work: Water Filters East; Odd job'],
        ['20,4', 'New work: A Midwife for the Cul-de-Sac'],
      ]),
    );
  });

  it('never name a site the ladder still hides', () => {
    const content = structuredClone(ctx.content);
    const w = done(crew(), 'transit-records');
    const site = content.maps
      .find((m) => m.id === w.map)
      ?.sites.find((s) => s.id === 'rustwater') as { hiddenUntil?: string };
    site.hiddenUntil = 'razor';
    const named = () =>
      wastesCells(w, content, [], null, 18, new Map(), nextPlaces(ctx, w)).find(
        (c) => c.key === '14,12',
      )?.site;
    expect(named()).toBeNull();
    w.ladder.beaten = ['razor'];
    expect(named()).toBe('Rustwater');
  });

  it('name an unexplored settlement and nothing else in the fog', () => {
    const w = done(crew(), 'transit-records');
    const explored = structuredClone(w.explored);
    const work = nextPlaces(ctx, w);
    const cells = wastesCells(w, ctx.content, [], null, 18, new Map(), work);
    const [cell, ...others] = cells.filter((c) => c.work);
    expect(others).toEqual([]);
    expect(cell).toMatchObject({
      key: '14,12',
      site: 'Rustwater',
      siteKind: 'settlement',
      terrain: null,
      quest: false,
      label: 'Rustwater (14,12), New work: Razor Kane',
    });
    expect(hexTip(cell as NonNullable<typeof cell>)).toEqual({
      title: 'Rustwater',
      lines: ['New work: Razor Kane'],
    });
    expect(cells.filter((c) => c.site).map((c) => c.site)).toEqual(['Gate Nine', 'Rustwater']);
    expect(w.explored).toEqual(explored);
    const rustwater = { col: 14, row: 12 };
    expect(wastesHexInfo(ctx, w, rustwater, undefined, work)).toMatchObject({
      title: 'Rustwater',
      lines: [
        expect.stringContaining('hexes away'),
        'New work: Razor Kane',
        'No one in the crew has seen this land.',
      ],
    });
    w.explored[w.map]?.push('14,12');
    expect(wastesHexInfo(ctx, w, rustwater, undefined, work).lines[1]).toBe('New work: Razor Kane');
  });

  it('keep the settlement in the view the map opens on', () => {
    const cell = (cx: number, terrain: string | null, work: string | null) => ({
      cx,
      cy: 50,
      terrain,
      work,
    });
    const cells = [cell(20, 'plains', null), cell(80, null, 'New work: x'), cell(95, null, null)];
    expect(knownBounds(cells, { width: 100, height: 100 }, 0)).toMatchObject({ x0: 0.2, x1: 0.8 });
  });
});
