import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/data/content.ts';
import { DungeonSchema, DungeonViewStyleSchema } from '../src/data/schemas/index.ts';
import { newDungeon } from '../src/game/dungeon/dungeon-edit.ts';

const content = loadContent();

// Sam's calls (2026-12-09): which look each authored dungeon takes.
const LOOKS = {
  crypt: [
    'old-barrow',
    'wardens-sepulchre',
    'ossuary-halls',
    'tallymans-ossuary',
    'sun-kings-tomb',
    'mourncourt',
  ],
  keep: ['ashgate-keep', 'grisks-hold', 'hollow-citadel', 'salt-keep', 'harrowmere'],
  waterworks: [
    'mire-vats',
    'drowned-cisterns',
    'buried-waterworks',
    'scrap-kings-pumpworks',
    'khans-barge',
  ],
  mine: ['karsh-mines', 'vaels-bunker'],
  library: ['night-archive', 'sunken-library'],
  shrine: ['ember-shrine'],
};

describe('dungeon looks (data/content/dungeons.json, view)', () => {
  it('gives every authored dungeon the look Sam picked, and uses every look', () => {
    const picked = Object.fromEntries(
      Object.entries(LOOKS).flatMap(([style, ids]) => ids.map((id) => [id, style])),
    );
    expect(
      Object.fromEntries(content.dungeons.map((d) => [d.id, d.view?.style ?? 'plain'])),
    ).toEqual(picked);
    const used = new Set(content.dungeons.map((d) => d.view?.style));
    for (const style of DungeonViewStyleSchema.options) expect(used).toContain(style);
  });

  it('accepts a known look, and rejects an unknown one or an extra field', () => {
    const d = content.dungeons[0];
    if (!d) throw new Error('no dungeon');
    expect(DungeonSchema.safeParse({ ...d, view: { style: 'shrine' } }).success).toBe(true);
    const plain = { ...d, view: undefined };
    expect(DungeonSchema.safeParse(plain).success).toBe(true);
    expect(DungeonSchema.safeParse({ ...d, view: { style: 'tomb' } }).success).toBe(false);
    expect(DungeonSchema.safeParse({ ...d, view: { style: 'crypt', tint: '#fff' } }).success).toBe(
      false,
    );
    expect(DungeonSchema.safeParse({ ...d, view: {} }).success).toBe(false);
  });

  it('leaves a dungeon made in the editor plain', () => {
    const region = content.regions[0];
    if (!region) throw new Error('no region');
    expect(newDungeon('new-one', 'New One', region, { col: 0, row: 0 }).view).toBeUndefined();
  });
});
