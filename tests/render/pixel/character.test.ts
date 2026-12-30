import { describe, expect, it } from 'vitest';
import type { Character } from '../../../src/data/schemas/index.ts';
import { FaceSchema, GarbSchema } from '../../../src/data/schemas/figure-content.ts';
import { BUST } from '../../../src/render/pixel/bust.ts';
import { FACES } from '../../../src/render/pixel/character/faces.ts';
import { GARB } from '../../../src/render/pixel/character/garb.ts';
import {
  characterLook,
  bandage,
  characterPixels,
  SCRATCHES,
  type CharacterLook,
  type Condition,
} from '../../../src/render/pixel/character/portrait.ts';
import { data, starter } from '../../game/combat/helpers.ts';

const well: Condition = { hp: 8, maxHp: 8, frail: false, dead: false };
const snag = starter('snag');
const wearing = (...ids: string[]): Character => ({
  ...snag,
  inventory: ids.map((id) => ({ id, quantity: 1, location: 'worn' as const })),
});
const look = (c: Character = snag, now: Partial<Condition> = {}) =>
  characterLook(data, c, { ...well, ...now });
const draw = (c?: Character, now?: Partial<Condition>) => characterPixels(look(c, now));
/** The part a desktop card shows (character-portrait.css): the middle, or the face alone. */
const crop = (pixels: Uint8ClampedArray, width = 26, height = 26) =>
  pixels
    .filter((_, i) => {
      const [x, y] = [Math.floor(i / 4) % BUST, Math.floor(i / (4 * BUST))];
      const [left, top] = [(BUST - width) / 2, (BUST - height) / 2];
      return x >= left && x < left + width && y >= top && y < top + height;
    })
    .join();
/** Everyone the game can make: each people, or each of its lineages. */
const folk: { people: string; lineage?: string }[] = data.content.peoples.flatMap((p) =>
  (p.lineages ?? [undefined]).map((l) => ({ people: p.id, ...(l && { lineage: l.id }) })),
);
const one = (of: (typeof folk)[number], id = 'char-1'): Character => ({ ...snag, ...of, id });

describe('a character’s face', () => {
  it('has a head of its own for every people and lineage, told apart on a card', () => {
    const faces = folk.map((f) => look(one(f)).face);
    expect(new Set(faces).size).toBe(folk.length);
    expect([...faces].sort()).toEqual([...FaceSchema.options].sort());
    expect(new Set(folk.map((f) => crop(draw(one(f)), 20, 22))).size).toBe(folk.length);
  });

  it('is the same every time, whatever order the gear is packed in', () => {
    expect(draw()).toHaveLength(BUST * BUST * 4);
    expect(draw()).toEqual(draw());
    const dressed = draw(wearing('clothes-noble', 'war-robe'));
    expect(dressed).not.toEqual(draw(wearing('clothes-noble')));
    expect(draw(wearing('war-robe', 'clothes-noble'))).toEqual(dressed);
  });

  it('varies among a people’s members, even with the same gear', () => {
    for (const f of folk) {
      const ids = Array.from({ length: 24 }, (_, i) => `char-${i}`);
      for (const [width, height] of [
        [26, 26],
        [20, 22],
      ])
        expect(
          new Set(ids.map((id) => crop(draw(one(f, id)), width, height))).size,
          `${f.people} ${f.lineage}`,
        ).toBeGreaterThan(20);
    }
  });

  it('borrows a head for a people or lineage this version doesn’t know', () => {
    const gnome = look(one({ people: 'gnome' }));
    expect(look(one({ people: 'merfolk' }))).toEqual(gnome);
    expect(look(one({ people: 'centaur', lineage: 'zebra' }))).toEqual(gnome);
  });
});

describe('worn gear', () => {
  it('shows each kind at the collar on a card, and leaves the face alone', () => {
    const base = look();
    const kinds = GarbSchema.options.map((garb) => characterPixels({ ...base, garb }));
    expect(new Set(kinds.map((p) => crop(p))).size).toBe(kinds.length);
    const collar = Math.min(...Object.values(GARB).map((l) => l.y));
    const face = (p: Uint8ClampedArray) => p.slice(0, BUST * collar * 4);
    for (const p of kinds) expect(face(p)).toEqual(face(kinds[0] as Uint8ClampedArray));
  });

  it('comes from the armor worn, over any clothes, and never from a shield or the pack', () => {
    const { garb } = data.content.equipmentRules;
    for (const { id, category } of data.srd.armor) {
      if (category === 'shield') continue;
      expect(look(wearing('clothes-noble', id)).garb, id).toBe(garb[id]);
    }
    expect(look(wearing('clothes-noble', 'large-shield', 'backpack')).garb).toBe('noble');
    expect(look(wearing('large-shield')).garb).toBe('tunic');
    expect(look(wearing()).garb).toBe('tunic');
    const packed = [{ id: 'great-armor', quantity: 1, location: 'stowed' as const }];
    expect(look({ ...snag, inventory: packed }).garb).toBe('tunic');
  });

  it('leaves out a centaur’s barding, which the portrait doesn’t reach', () => {
    const barded = wearing('great-armor');
    barded.inventory = barded.inventory.map((e) => ({ ...e, barding: true as const }));
    expect(look(barded).garb).toBe('tunic');
  });
});

describe('wounds', () => {
  const at = (hp: number, maxHp = 8) => look(snag, { hp, maxHp });

  it('scratch at half, bandage at a quarter and close the eyes at none', () => {
    expect([8, 5, 4, 3, 2, 1].map((hp) => at(hp).health)).toEqual([
      'fine',
      'fine',
      'hurt',
      'hurt',
      'low',
      'low',
    ]);
    expect([1, 0, -3].map((hp) => at(hp).down)).toEqual([false, true, true]);
    // Not rounded: one point over half or a quarter of a big pool is over it.
    expect([101, 100, 51, 50].map((hp) => at(hp, 200).health)).toEqual([
      'fine',
      'hurt',
      'hurt',
      'low',
    ]);
  });

  it('show on a card for every people, each unlike the last, and heal away', () => {
    for (const f of folk) {
      const states: Partial<Condition>[] = [
        {},
        { hp: 4 },
        { hp: 2 },
        { hp: 0 },
        { frail: true },
        { hp: 0, dead: true },
      ];
      const cards = states.map((now) => crop(draw(one(f), now), 20, 22));
      expect(new Set(cards).size, `${f.people} ${f.lineage}`).toBe(states.length);
      expect(draw(one(f), { hp: 8 })).toEqual(draw(one(f)));
    }
  });

  it('close the eyes of the dead whatever their hit points say', () => {
    expect(look(snag, { hp: 8, dead: true })).toMatchObject({ down: true, dead: true });
  });

  it('leave a Frail face paler, and a dead one greyer still', () => {
    const vivid = (p: Uint8ClampedArray) => {
      let sum = 0;
      for (let i = 0; i < p.length; i += 4) {
        const rgb = [p[i], p[i + 1], p[i + 2]] as number[];
        sum += Math.max(...rgb) - Math.min(...rgb);
      }
      return sum;
    };
    for (const f of folk) {
      const frail = vivid(draw(one(f), { frail: true }));
      expect(frail).toBeLessThan(vivid(draw(one(f))));
      expect(vivid(draw(one(f), { dead: true })), `${f.people} ${f.lineage}`).toBeLessThan(frail);
    }
  });
});

describe('the art', () => {
  const KEYS = 'kWRFxyzghijlmnotuvwGH12345abcdpqrseYP.';
  const layers = [
    ...Object.entries(GARB).map(([name, l]) => ({ name, l, drop: 0 })),
    ...Object.entries(FACES).flatMap(([name, f]) =>
      [
        f.head,
        ...f.styles,
        ...f.marks,
        f.shut,
        f.drawn,
        { x: f.cheek[0], y: f.cheek[1], rows: SCRATCHES },
        { x: f.brow[0], y: f.brow[1], rows: bandage(f.brow[2]) },
      ].map((l) => ({ name, l, drop: f.drop })),
    ),
  ];

  it('stays inside the frame, in inks that are mixed', () => {
    for (const { name, l } of layers)
      for (const row of l.rows) {
        expect(l.x + row.length, `${name}: ${row}`).toBeLessThanOrEqual(BUST);
        expect(
          [...row].filter((k) => !KEYS.includes(k)),
          `${name}: ${row}`,
        ).toEqual([]);
      }
    expect(layers.every(({ l, drop }) => l.x >= 0 && l.y + drop >= 0)).toBe(true);
  });

  it('covers the frame for every look', () => {
    const base: CharacterLook = look();
    for (const face of FaceSchema.options)
      for (const garb of GarbSchema.options) {
        const p = characterPixels({ ...base, face, garb });
        expect(p.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
      }
  });
});
