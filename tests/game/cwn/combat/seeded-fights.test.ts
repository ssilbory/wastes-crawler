import { describe, expect, it } from 'vitest';
import { KINDS } from './seeded-fights.ts';
import { transcript, type Transcript } from './seeded-play.ts';

const kept = new Map<string, Transcript>();
/** Twenty fights of a kind, played once for all the tests here. */
function fights(kind: string, restless: boolean): Transcript {
  const key = `${kind} ${restless}`;
  const t = kept.get(key) ?? transcript(kind, 20, restless);
  kept.set(key, t);
  return t;
}

// Twenty fights of each kind, on auto-resolve and with a restless crew: the logs, the blows, the
// fighters left, and the RNG's state, hashed. A change meant to alter fights updates these with
// `pnpm test -u`; any other change that breaks them altered a rule, a roll, or a log line.
const played = (restless: boolean) =>
  Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, fights(kind, restless).hash]));

// Slow under coverage on a busy machine.
describe('seeded fights play out as they always have', { timeout: 60_000 }, () => {
  it('on auto-resolve', () => {
    expect(played(false)).toMatchInlineSnapshot(`
      {
        "deeper dungeon": "2dcb7b696b963346",
        "dungeon": "a1c6801c7a165ec9",
        "dungeon on ground": "8fe674736e403775",
        "foot": "7cd69c01fc2215c2",
        "foot on ground": "fe4e25c635db70b4",
        "hired": "936a2492a9ae5233",
        "hired on ground": "030dd14455a3b339",
        "magic": "e485f4812fc30337",
        "magic on ground": "59fd5a70eec791b8",
        "magic road": "4057589421cb9a8e",
        "road": "ec6558e02254f1cc",
        "spirits": "c835427845c8ddc0",
        "undead": "18e17ceeb3555515",
      }
    `);
  });

  it('with orders of every kind', () => {
    expect(played(true)).toMatchInlineSnapshot(`
      {
        "deeper dungeon": "77f38b69c0a8c10f",
        "dungeon": "9b3d8f0a769bdb88",
        "dungeon on ground": "7b60eded47f47af0",
        "foot": "9f313eb7545f6ec7",
        "foot on ground": "452094a01c361d41",
        "hired": "06db5a2149d9abec",
        "hired on ground": "d53531d09a520d51",
        "magic": "756a1425cb588289",
        "magic on ground": "12068e63beff2149",
        "magic road": "f48803f33bc4af4e",
        "road": "1ce2780d3a88ea6d",
        "spirits": "97b6be03e960819d",
        "undead": "ef3299156d4adebf",
      }
    `);
  });

  it('covers the rules an attack reads', () => {
    const all = Object.keys(KINDS)
      .flatMap((kind) => [false, true].flatMap((r) => fights(kind, r).lines))
      .join('\n');
    for (const line of [
      'saw that miss coming',
      'strains for another blow',
      'head shot',
      'Disrupt tears into',
      'Shock Burst goes off',
      'charges.',
      'aura sears',
      'throws itself in front of',
      'shrugs off the Shock',
      'stopped by armor',
      'Traumatic Hit',
      'soaked',
    ])
      expect(all).toContain(line);
  });
});
