import { describe, expect, it } from 'vitest';
import type { WastesRoadLine, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { groupText } from '../../../../src/game/cwn/wastes/groups.ts';
import { viewOf } from '../../../../src/game/cwn/wastes/map.ts';
import { readWastesSlot } from '../../../../src/game/cwn/wastes/save.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { rigNightText } from '../../../../src/render/wastes-split.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { maxRoll, minRoll } from '../../../../src/rules/dice.ts';
import { hexKey, neighbors } from '../../../../src/rules/hex.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { content, ctx, operator } from './helpers.ts';
import { MIXED_LINES } from './mixed-lines.ts';
import { OLD_LINES } from './old-lines.ts';

// A save names foes by their line's place on the map's table (docs/rules-adaptation.md, Chrome
// Wastes: Mixed groups), so the lines from before mixed groups are kept, never met anew.

const dice = (d: WastesRoadLine['count'] | null): string =>
  d === null
    ? '-'
    : typeof d === 'number'
      ? String(d)
      : `${d.count}d${d.sides}${d.modifier > 0 ? '+' : ''}${d.modifier || ''}`;
const written = (e: WastesRoadLine): string =>
  `${e.kind}:${e.id} ${dice(e.count)} ${[e.bullets, e.scrap, e.fuel].map(dice).join('/')}` +
  (e.ride ? ` in ${e.ride.model} x${e.ride.crew}` : '') +
  (e.captive ? ` holds ${e.captive}` : '');

const every = content.maps.flatMap((map) =>
  nth([OLD_LINES[map.id] ?? []], 0).map((line, entry) => ({ map, line, entry })),
);

/** A game on this map as version 7 saved it before mixed groups, with no field of theirs. */
function old(map: string, patch: Partial<Record<keyof WastesWorld, unknown>>): WastesWorld {
  const w: Record<string, unknown> = {
    ...newWastesWorld(ctx, [operator('a'), operator('b')], createRng('old')),
    map,
    ...patch,
  };
  delete w.scoutedGroups;
  const slot = readWastesSlot(JSON.stringify(w));
  if (slot.kind !== 'world') throw new Error(slot.kind);
  return slot.world;
}
const met = (entry: number, group?: 'rig') => ({
  entry,
  count: 3,
  hostile: true,
  scouted: false,
  caught: false,
  ...(group && { group, ambush: 'spotted' }),
});
const lineOf = (w: WastesWorld, entry: number): WastesRoadLine =>
  nth(viewOf(content, w.map).map.encounters, entry);

describe('a save from before mixed groups', () => {
  it('finds every line where it was, with the foes, numbers, and loot it had', () => {
    for (const map of content.maps) {
      const lines = OLD_LINES[map.id] ?? [];
      expect(map.encounters.slice(0, lines.length).map(written)).toEqual(lines);
      expect(map.encounters.slice(0, lines.length).some((e) => e.followers)).toBe(false);
    }
    expect(every).toHaveLength(93);
  });

  it('keeps a meeting waiting, at the road or a parked rig, and what came last night', () => {
    for (const { map, entry } of every) {
      const night = { event: 'attacked', entry, fuel: 0, bullets: 0, scrap: 0 };
      const away = {
        rigAt: { col: 1, row: 1 },
        stayed: ['b'],
        bullets: 0,
        fuel: 0,
        finds: { scrap: 0 },
        nights: 2,
        lostRest: true,
        rigEncounter: met(entry, 'rig'),
        lastNight: night,
        trouble: { ...night, day: 1 },
      };
      const together = old(map.id, { encounter: met(entry) });
      expect(together.encounter).toEqual(met(entry));
      expect(together.scoutedGroups).toEqual({});
      const w = old(map.id, { encounter: null, away });
      expect(w.away).toMatchObject({
        rigEncounter: met(entry, 'rig'),
        lastNight: night,
        trouble: { ...night, day: 1 },
      });
      expect(groupText(ctx, lineOf(w, entry), met(entry))).toMatch(/^3 × /);
      expect(rigNightText(ctx, w)).toMatch(/^[^,]+ came at the rig in the night\.$/);
    }
  });

  it('fights the foes who were waiting, as many as there were, and strips them', () => {
    for (const { map, entry } of every) {
      const w = old(map.id, { encounter: met(entry) });
      const { id, ride } = lineOf(w, entry);
      const b = beginFight(ctx, w, createRng('fight'));
      const foes = b.combatants.filter((c) => c.side === 'enemy' && !c.spirit);
      const people = foes.filter((c) => c.kind !== 'vehicle');
      expect(foes.length - people.length).toBe(ride ? 3 : 0);
      expect(people.map((c) => c.id)).toEqual(
        Array.from({ length: 3 * (ride?.crew ?? 1) }, (_, i) => `${id}-${i}`),
      );
      expect(people.some((c) => c.leads)).toBe(false);
      for (const c of foes) Object.assign(c, { status: 'dead', hp: 0 });
      b.winner = 'party';
      endFight(ctx, w, b, createRng('after'));
      expect(w.foes[`${lineOf(w, entry).kind}:${id}`]).toMatchObject({ beaten: 1 });
    }
  });

  it('meets what the drones saw where they saw it', () => {
    for (const { map, entry } of every) {
      const e = nth(map.encounters, entry);
      const view = viewOf(content, map.id);
      const at = nth(
        map.terrain.flatMap((row, r) =>
          [...row].flatMap((_, c) => {
            const from = { col: c, row: r };
            const to = neighbors(from).find(view.passable);
            return view.passable(from) && !view.site(from) && to && !view.site(to)
              ? [{ from, to }]
              : [];
          }),
        ),
        0,
      );
      const w = old(map.id, { position: at.from, scouted: { [hexKey(at.to)]: entry } });
      w.explored[map.id] = [hexKey(at.to)];
      expect(wastesHexInfo(ctx, w, at.to).lines.at(-1)).toMatch(/^Scouted: [^,]+ waiting$/);
      expect(step(ctx, w, at.to, createRng(`drive ${entry}`))).toBeNull();
      expect(w.encounter).toMatchObject({ entry, scouted: true });
      expect(w.encounter?.followers).toBeUndefined();
      const n = w.encounter?.count ?? 0;
      const [least, most] =
        typeof e.count === 'number'
          ? [e.count, e.count]
          : [Math.max(1, minRoll(e.count)), maxRoll(e.count)];
      expect(n >= least && n <= most).toBe(true);
    }
  });
});

describe('a save from after mixed groups', () => {
  it('finds every group where it was, with the foes and numbers it had', () => {
    const foes = (e: WastesRoadLine) =>
      [e, ...(e.followers ?? [])].map((x) => `${x.id} ${dice(x.count)}`).join(', ');
    for (const map of content.maps) {
      const from = (OLD_LINES[map.id] ?? []).length;
      const lines = MIXED_LINES[map.id] ?? [];
      expect(lines.length).toBeGreaterThan(0);
      expect(map.encounters.slice(from, from + lines.length).map(foes)).toEqual(lines);
    }
  });
});
