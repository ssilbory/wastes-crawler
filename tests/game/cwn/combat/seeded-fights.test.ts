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
        "dungeon on ground": "2964d9b62e9f057f",
        "foot": "7cd69c01fc2215c2",
        "foot on ground": "740d787ba29ac14e",
        "hired": "936a2492a9ae5233",
        "hired on ground": "6518659cad55a1e8",
        "magic": "e485f4812fc30337",
        "magic on ground": "1d19d8b2261af2fc",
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
        "dungeon on ground": "f787722477e89f71",
        "foot": "9f313eb7545f6ec7",
        "foot on ground": "bcf8e4753c74f379",
        "hired": "06db5a2149d9abec",
        "hired on ground": "2f7d6d539e2f77e6",
        "magic": "756a1425cb588289",
        "magic on ground": "511e2f4dc540dab0",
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
