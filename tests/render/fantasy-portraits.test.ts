import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allMonsters } from '../../src/data/monsters.ts';
import {
  encounterPortrait,
  overlandPortraits,
  ROW_SHOWN,
} from '../../src/render/encounter-portrait.ts';
import { data } from '../game/combat/helpers.ts';

const monsters = allMonsters(data.srd, data.content);
const tables = data.content.encounterTables.flatMap((t) =>
  t.entries.flatMap((e) => e.groups.map((g) => g.monster)),
);
const fixed = data.content.dungeons.flatMap((d) =>
  d.levels.flatMap((l) => [
    ...l.garrisons.map((g) => g.enemies),
    ...l.captives.map((c) => c.guards),
    ...l.specials.flatMap((s) => (s.kind === 'cache' && s.guards ? [s.guards] : [])),
  ]),
);

describe('fantasy encounter portraits (ADR 0006)', () => {
  it('resolves the tables and fixed dungeon groups to portraits or their own fallback figures', () => {
    for (const id of new Set([...tables, ...fixed.flat(2)])) {
      const monster = monsters.find((m) => m.id === id);
      expect(monster, id).toBeDefined();
      const [foe] = encounterPortrait(data, [[id]]);
      expect(foe?.portrait, id).toBe(monster?.portrait);
      expect(foe?.figure.kind, id).toBe('monster');
      expect(overlandPortraits(data, [[id]])).toEqual(monster?.portrait ? [monster.portrait] : []);
    }
  });

  it('ships every assigned portrait as a 192-pixel RGBA PNG with its prompt', () => {
    for (const { portrait } of monsters) {
      if (!portrait) continue;
      const base = 'public/art/' + portrait;
      const png = readFileSync(base + '.png');
      expect(png.toString('ascii', 1, 4)).toBe('PNG');
      expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([192, 192, 6]);
      expect(readFileSync(base + '.prompt.txt', 'utf8').trim()).not.toBe('');
    }
  });

  it('tries distinct illustrations in formation order, including after a missing first image', () => {
    const rows = [
      ['human-raider', 'beastman-trooper', 'beastman-trooper'],
      ['predator-beastman', 'barrow-rat'],
    ];
    expect(overlandPortraits(data, rows)).toEqual([
      'beastman-trooper',
      'predator-beastman',
      'barrow-rat',
    ]);
    expect(encounterPortrait(data, rows).map((f) => f.portrait)).toEqual([
      'barrow-rat',
      'predator-beastman',
      'beastman-trooper',
      'beastman-trooper',
      undefined,
    ]);
  });

  it.each([3, 5, 8])('stands a lone rear foe in a gap behind %i troopers', (count) => {
    const rows = [Array<string>(count).fill('beastman-trooper'), ['predator-beastman']];
    const group = encounterPortrait(data, rows);
    expect(group).toEqual(encounterPortrait(data, rows));
    const centers = group.map((f) => f.x + f.size / 2);
    const middle = Math.ceil(group.length / 2);
    expect(centers[0]).toBeCloseTo(
      ((centers[middle] as number) + (centers[middle + 1] as number)) / 2,
    );
    expect(group[0]?.portrait).toBe('predator-beastman');
    expect(group).toHaveLength(1 + Math.min(count, ROW_SHOWN));
  });

  it('keeps all fixed formations inside the frame with their original rows and foot positions', () => {
    for (const rows of fixed) {
      const group = encounterPortrait(data, rows);
      expect(group.length).toBe(rows.reduce((n, r) => n + Math.min(r.length, ROW_SHOWN), 0));
      for (const { x, y, size, key, depth } of group) {
        const [r, i] = key.split('-').map(Number) as [number, number];
        const width = Math.min(ROW_SHOWN, (rows[r] as string[]).length);
        expect(depth).toBe(r + 2);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + size).toBeLessThanOrEqual(320);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + size).toBe(
          Math.round(([201, 155, 133][r] as number) - Math.abs(i - (width - 1) / 2) * 5),
        );
      }
    }
  });
});
