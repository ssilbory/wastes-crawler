import { describe, expect, it } from 'vitest';
import { camp } from '../../../src/game/world/activities.ts';
import { headForTown, route, setDestination, suggestPlan } from '../../../src/game/world/plans.ts';
import { regionMap } from '../../../src/game/world/region.ts';
import type { Member, World } from '../../../src/game/world/types.ts';
import { data, member, world } from './helpers.ts';

/** Gives a member a build under way and, unless told not to, the crafting tools. */
function crafting(w: World, m: Member, withTools = true): void {
  w.projects.push({
    crafter: m.id,
    kind: 'gear',
    item: 'spear-light',
    quality: 'normal',
    daysLeft: 7,
    town: 'westhold',
    staying: false,
  });
  if (!withTools) return;
  const kit = { id: data.content.craftingRules.tools.id, quantity: 1, location: 'stowed' as const };
  m.character = { ...m.character, inventory: [...m.character.inventory, kit] };
}

describe('destinations', () => {
  it('accepts known reachable hexes, and clears on arrival or null', () => {
    const w = world();
    expect(setDestination(w, data, { col: 4, row: 8 })).toBe(true);
    expect(route(w, data)).toEqual([{ col: 4, row: 8 }]);
    expect(setDestination(w, data, { col: 3, row: 8 })).toBe(true);
    expect(w.destination).toBeNull();
    expect(route(w, data)).toEqual([]);
    expect(setDestination(w, data, null)).toBe(false);
  });

  it('heads toward an unexplored hex, routing to the edge of the known map', () => {
    const w = world();
    expect(setDestination(w, data, { col: 20, row: 8 })).toBe(true);
    expect(w.destination).toEqual({ col: 20, row: 8 });
    expect(route(w, data)).toEqual([{ col: 4, row: 8 }]);
    // South of the lake, every known hex nearer the hills beyond it is water.
    Object.assign(w, { position: { col: 6, row: 7 }, visited: new Set(['6,7']) });
    expect(setDestination(w, data, { col: 6, row: 3 })).toBe(false);
    expect(w.destination).toEqual({ col: 20, row: 8 });
    // A destination set before the party came here, hemmed in by water, has no route to draw.
    w.destination = { col: 6, row: 3 };
    expect(route(w, data)).toEqual([]);
  });
});

describe('the nearest town', () => {
  /** The whole region charted, as if on a trade-route map. */
  const charted = (w: World) => {
    const map = regionMap(data, w.region);
    w.routes[w.region] = Array.from({ length: map.width * map.height }, (_, i) => {
      return `${i % map.width},${Math.floor(i / map.width)}`;
    });
  };

  it('heads for the town cheapest to reach, not the one the party stands in', () => {
    const w = world();
    expect(headForTown(w, data)).toBeNull();
    expect(w.destination).toBeNull();
    charted(w);
    const name = headForTown(w, data);
    expect(name).not.toBeNull();
    expect(name).not.toBe('Rubblegate');
    expect(w.destination).not.toBeNull();
    w.position = { col: 4, row: 8 };
    expect(headForTown(w, data)).toBe('Rubblegate');
    expect(w.destination).toEqual({ col: 3, row: 8 });
  });
});

describe('suggested plans', () => {
  it('hikes by day with the best guide and lookout', () => {
    const w = world();
    w.destination = { col: 4, row: 8 };
    expect(suggestPlan(w, data)).toEqual({ kind: 'hike', leader: 'm-0', watcher: 'm-2' });
    expect(suggestPlan(w, data, 'camp').kind).toBe('camp');
    w.quarter = 2;
    expect(suggestPlan(w, data).kind).toBe('camp');
    expect(suggestPlan(w, data, 'hike').kind).toBe('hike');
    w.quarter = 0;
    const lone = world();
    lone.members = [member(lone, 'Snag')];
    lone.destination = { col: 4, row: 8 };
    expect(suggestPlan(lone, data)).toEqual({ kind: 'hike', leader: 'm-0', watcher: 'm-0' });
    // Alone in the evening, the one member keeps watch instead of sleeping.
    Object.assign(lone, { destination: null, position: { col: 5, row: 9 }, quarter: 2 });
    expect(suggestPlan(lone, data)).toEqual({ kind: 'camp', activities: { 'm-0': 'watch' } });
    lone.members = [];
    lone.destination = { col: 4, row: 8 };
    lone.quarter = 0;
    expect(suggestPlan(lone, data)).toEqual({ kind: 'hike', leader: null, watcher: null });
  });

  it('rests in town, sleeping from the evening on', () => {
    const w = world();
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'rest', 'm-3': 'rest' } });
    w.quarter = 2;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'sleep' } });
  });

  it('forages and hunts by day without a destination', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'forage', 'm-1': 'hunt', 'm-2': 'rest', 'm-3': 'rest' },
    });
  });

  it('makes camp and keeps watch in the evening, and swaps sleepers at night', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    w.camp = 'none';
    w.quarter = 2;
    const evening = suggestPlan(w, data);
    expect(evening).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'make-camp', 'm-1': 'sleep', 'm-2': 'watch', 'm-3': 'sleep' },
    });
    w.camp = 'made';
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'sleep' } });
    member(w, 'Grukk').slept = true;
    member(w, 'Fizzwick').slept = true;
    w.quarter = 3;
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'sleep', 'm-1': 'forage', 'm-2': 'sleep', 'm-3': 'watch' },
    });
  });

  it('sends those with Survival who have slept for food at night instead of resting', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    w.camp = 'made';
    w.quarter = 3;
    for (const name of ['Snag', 'Grukk', 'Fizzwick']) member(w, name).slept = true;
    // Snag has Survive; Grukk and Fizzwick don't, so one watches and the other rests.
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'forage', 'm-1': 'rest', 'm-2': 'sleep', 'm-3': 'watch' },
    });
    const grukk = member(w, 'Grukk');
    grukk.character = { ...grukk.character, skills: { ...grukk.character.skills, survive: 0 } };
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'forage', 'm-1': 'hunt' } });
    // Unslept, Snag sleeps and Grukk forages in his place.
    member(w, 'Snag').slept = false;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'sleep', 'm-1': 'forage' } });
    // In the evening no one has slept yet, so nobody goes for food then.
    for (const m of w.members) m.slept = false;
    w.quarter = 2;
    const evening = suggestPlan(w, data);
    expect(evening.kind === 'camp' && Object.values(evening.activities)).not.toContain('forage');
  });

  it('gives the night watch to a rested survivor when everyone rested has Survival', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    w.camp = 'made';
    w.quarter = 3;
    member(w, 'Snag').slept = true;
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'watch', 'm-1': 'sleep', 'm-2': 'sleep', 'm-3': 'sleep' },
    });
  });

  it('has a crafter with tools craft the day’s camp shifts instead of foraging or hunting', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    crafting(w, member(w, 'Snag'), false);
    // Without tools, Snag forages as before.
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'forage' } });
    w.projects = [];
    crafting(w, member(w, 'Snag'));
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'craft', 'm-1': 'forage', 'm-2': 'hunt', 'm-3': 'rest' },
    });
    // In town the work waits for the workshop.
    w.position = { col: 3, row: 8 };
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'rest' } });
  });

  it.each([
    ['mod', 'craft'],
    ['strip', 'forage'],
  ] as const)('sets a crafter whose only work is a %s to %s', (kind, activity) => {
    const w = world();
    w.position = { col: 5, row: 9 };
    crafting(w, member(w, 'Snag'));
    w.projects = [
      { ...(w.projects[0] as World['projects'][0]), kind, mod: 'customized', target: 's1' },
    ];
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': activity } });
  });

  it('spares a crafter the watch while anyone else can keep it', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    w.camp = 'made';
    w.quarter = 2;
    crafting(w, member(w, 'Lirael'));
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'sleep', 'm-1': 'sleep', 'm-2': 'sleep', 'm-3': 'watch' },
    });
    member(w, 'Lirael').slept = true;
    member(w, 'Grukk').slept = true;
    w.quarter = 3;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-1': 'watch', 'm-2': 'craft' } });
    // With the rations out, the crafter looks for food, unless someone else is up to.
    w.rations = 0;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-1': 'watch', 'm-2': 'forage' } });
    member(w, 'Snag').slept = true;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'forage', 'm-2': 'craft' } });
    member(w, 'Snag').slept = false;
    // A lone crafter still keeps watch.
    member(w, 'Grukk').slept = false;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-2': 'watch' } });
  });

  it('has a crafter who has slept craft the evening and night shifts instead of resting', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    w.camp = 'made';
    w.quarter = 2;
    crafting(w, member(w, 'Snag'));
    member(w, 'Snag').slept = true;
    member(w, 'Grukk').slept = true;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'craft', 'm-1': 'forage' } });
    member(w, 'Grukk').slept = false;
    // Sleep still comes first.
    member(w, 'Snag').slept = false;
    w.quarter = 3;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'sleep' } });
    // Snag has Survive, but crafts rather than forages or hunts.
    member(w, 'Snag').slept = true;
    for (const name of ['Grukk', 'Lirael', 'Fizzwick']) member(w, name).slept = true;
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'craft' } });
    w.projects = [];
    expect(suggestPlan(w, data)).toMatchObject({ activities: { 'm-0': 'forage' } });
  });

  it('sends a crafter for food only with the rations out and everyone crafting', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    for (const m of w.members) crafting(w, m);
    const jobs = () => {
      const plan = suggestPlan(w, data);
      return plan.kind === 'camp' ? Object.values(plan.activities).sort() : [];
    };
    expect(jobs()).toEqual(['craft', 'craft', 'craft', 'craft']);
    w.rations = 0;
    expect(suggestPlan(w, data)).toEqual({
      kind: 'camp',
      activities: { 'm-0': 'forage', 'm-1': 'craft', 'm-2': 'craft', 'm-3': 'craft' },
    });
    Object.assign(w, { camp: 'made', quarter: 3 });
    for (const m of w.members) m.slept = true;
    expect(jobs()).toEqual(['craft', 'craft', 'forage', 'watch']);
    w.rations = 6;
    expect(jobs()).toEqual(['craft', 'craft', 'craft', 'watch']);
  });

  it('always has someone awake look for food once the watch is kept', () => {
    const w = world();
    Object.assign(w, { position: { col: 5, row: 9 }, camp: 'made' });
    for (const m of w.members) crafting(w, m);
    const builds = w.projects;
    const jobs = (rations: World['rations']) => {
      w.rations = rations;
      const plan = suggestPlan(w, data);
      return plan.kind === 'camp' ? Object.values(plan.activities) : [];
    };
    for (let n = 0; n < 4 * 16 * 16; n++) {
      w.quarter = n % 4;
      w.members.forEach((m, i) => (m.slept = ((n >> (2 + i)) & 1) === 1));
      w.projects = builds.filter((_, i) => ((n >> (6 + i)) & 1) === 1);
      const fed = jobs(6);
      expect(!fed.includes('rest') || fed.includes('forage'), `case ${n}`).toBe(true);
      const out = jobs(0);
      const idle = out.includes('rest') || out.includes('craft');
      expect(!idle || out.includes('forage'), `case ${n}, rations out`).toBe(true);
    }
    // Two plans for each of 1,024 cases: over the usual 5 seconds on a slow machine.
  }, 30_000);

  it('takes half a day off the build for each camp quarter spent crafting', () => {
    const w = world();
    w.position = { col: 5, row: 9 };
    crafting(w, member(w, 'Fizzwick'));
    camp(w, data, { 'm-3': 'craft' });
    expect(w.projects[0]?.daysLeft).toBe(6.5);
    expect(w.log.at(-1)).toContain('Fizzwick works on the Spear, Light.');
  });
});
