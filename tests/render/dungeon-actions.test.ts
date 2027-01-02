import { describe, expect, it } from 'vitest';
import { BURROWER } from '../../src/game/dungeon/burrow.ts';
import type { World } from '../../src/game/world/types.ts';
import { SIGIL } from '../../src/game/world/waygates.ts';
import { dungeonActions, stairsLabel } from '../../src/render/dungeon-actions.ts';
import { below, place, state } from '../game/dungeon/helpers.ts';
import { data, encounter, member, world } from '../game/world/helpers.ts';

const labels = (w: World, now = { walking: false, canCamp: false }) =>
  dungeonActions(w, data, now).map((a) => a.label);

/** Lirael and Fizzwick with a spell each that helps underground. */
function casters(w: World): void {
  for (const [name, cls, spell] of [
    ['Lirael', 'full-elementalist', BURROWER],
    ['Fizzwick', 'full-high-mage', SIGIL],
  ] as const) {
    const m = member(w, name);
    m.character = {
      ...m.character,
      classes: { current: cls, levels: { [cls]: 9 } },
      spells: { known: [spell], prepared: [spell] },
    };
  }
}

describe('what the party can do underground', () => {
  it('lights the way out, and keeps it in the bar on a phone', () => {
    const w = below();
    const [exit, search] = dungeonActions(w, data, { walking: false, canCamp: false });
    expect(exit).toMatchObject({ key: 'climb', lit: true, bar: true, deed: { kind: 'climb' } });
    expect(exit?.label).toBe(stairsLabel(w, data));
    expect(search).toMatchObject({ label: 'Search (1 turn)', lit: false, bar: false });
  });

  it('names the level the stairs lead to, unlit', () => {
    const w = below();
    const down = data.content.dungeons
      .find((d) => d.id === 'old-barrow')
      ?.levels.find((l) => l.id === 'barrow-upper')
      ?.links.find((l) => !('surface' in l.to));
    if (!down) throw new Error('no stairs down');
    place(w, 'barrow-upper', down.at.x, down.at.y, 'n');
    const [stairs] = dungeonActions(w, data, { walking: true, canCamp: false });
    expect(stairs?.label).toMatch(/^Take the stairs to /);
    expect(stairs).toMatchObject({ lit: false, bar: true });
  });

  it('puts a known trap ahead in the bar, before everything else', () => {
    const w = place(below(), 'barrow-upper', 4, 7, 'n');
    state(w).traps['barrow-upper'] = { '4,6': 'noticed' };
    const actions = dungeonActions(w, data, { walking: true, canCamp: false });
    expect(actions.map((a) => [a.label, a.bar])).toEqual([
      ['Disarm the dart trap (1 turn)', true],
      ['Step onto the dart trap', true],
      ['Search (1 turn)', false],
    ]);
  });

  it('offers the walk back to seen stairs, but not while walking', () => {
    const w = below();
    state(w).seen['barrow-upper'] = Array.from(
      { length: 100 },
      (_, i) => `${i % 10},${(i / 10) | 0}`,
    );
    place(w, 'barrow-upper', 4, 8, 'n');
    const walk = dungeonActions(w, data, { walking: false, canCamp: false })[0];
    expect(walk).toMatchObject({ label: 'Walk to the stairs', bar: false, deed: { kind: 'walk' } });
    expect(labels(w, { walking: true, canCamp: false })).toEqual(['Search (1 turn)']);
  });

  it('offers each caster’s spell, and camp on a safe square', () => {
    const w = place(below(), 'barrow-upper', 5, 1, 'e');
    casters(w);
    const actions = dungeonActions(w, data, { walking: true, canCamp: true });
    expect(actions.map((a) => a.label)).toEqual([
      'Search (1 turn)',
      'Lirael: dig through the wall ahead (1 turn)',
      'Fizzwick: escape to the surface with the Ochre Sigil',
      'Camp',
    ]);
    expect(new Set(actions.map((a) => a.key)).size).toBe(actions.length);
  });

  it('offers nothing in an encounter or above ground', () => {
    const w = below();
    w.encounter = encounter([['thug-or-militia']]);
    expect(labels(w)).toEqual([]);
    expect(labels(world())).toEqual([]);
    expect(stairsLabel(world(), data)).toBeNull();
  });
});
