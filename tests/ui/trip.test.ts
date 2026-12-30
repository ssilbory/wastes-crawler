import { describe, expect, it } from 'vitest';
import type { World } from '../../src/game/world/types.ts';
import { takeTrip, travelForm, tripOf } from '../../src/ui/world/trip.ts';
import { data, encounter, member, world } from '../game/world/helpers.ts';

const hex = (col: number, row: number) => ({ col, row });
const START = hex(3, 8);

function stopped(col: number, row: number): World {
  const w = world();
  w.position = hex(col, row);
  return w;
}

describe('the trip to play back', () => {
  it('follows every hex from the start to the stop', () => {
    const w = stopped(5, 8);
    const trail = [hex(4, 8), hex(5, 8)];
    expect(tripOf(w, data, 'foot', START, trail)).toEqual({
      form: 'foot',
      arrival: 'foot',
      path: [START, ...trail],
    });
  });

  it('is nothing for a party that stayed put, but plays a loop back to the start', () => {
    const w = stopped(3, 8);
    expect(tripOf(w, data, 'foot', START, [])).toBeNull();
    const loop = [hex(4, 8), hex(3, 8)];
    expect(tripOf(w, data, 'foot', START, loop)?.path).toEqual([START, ...loop]);
  });

  it('marks only the stop when the way there has a gap or ends elsewhere', () => {
    const arrival = { form: 'foot', arrival: 'foot', path: [hex(6, 8)] };
    const w = stopped(6, 8);
    expect(tripOf(w, data, 'foot', START, [])).toEqual(arrival);
    expect(tripOf(w, data, 'foot', START, [hex(4, 8), hex(6, 8)])).toEqual(arrival);
    expect(tripOf(w, data, 'foot', START, [hex(4, 8), hex(4, 8), hex(6, 8)])).toEqual(arrival);
    expect(tripOf(w, data, 'foot', START, [hex(4, 8), hex(5, 8)])).toEqual(arrival);
  });

  it('gives way to an encounter, a dungeon, a realm’s end or a lost party', () => {
    const trail = [hex(4, 8)];
    for (const change of [
      (w: World) => (w.encounter = encounter([['thug-or-militia']])),
      (w: World) => (w.dungeon = {} as World['dungeon']),
      (w: World) => (w.realmEnd = 'reached'),
      (w: World) => (w.members = []),
    ]) {
      const w = stopped(4, 8);
      expect(tripOf(w, data, 'foot', START, trail)).not.toBeNull();
      change(w);
      expect(tripOf(w, data, 'foot', START, trail)).toBeNull();
    }
  });

  it('remembers how the party set out, though the coach is gone on arrival', () => {
    const w = world();
    w.coach = { route: 'west-road', to: 'eastmarch', path: [hex(4, 8)], checkedDay: null };
    const { result, trip } = takeTrip(w, data, (trail) => {
      w.coach = null;
      w.position = hex(4, 8);
      trail.push(hex(4, 8));
      return 'there';
    });
    expect(result).toBe('there');
    expect(trip).toEqual({ form: 'coach', arrival: 'foot', path: [START, hex(4, 8)] });
    expect(travelForm(w, data)).toBe('foot');
  });
});

describe('how the party travels', () => {
  const mount = (w: World, name: string, n: number) =>
    w.mounts.push({
      id: `mount-${n}`,
      type: 'riding-elk',
      name: `Elk ${n}`,
      hp: 8,
      maxHp: 8,
      rider: member(w, name).id,
      inventory: [],
    });
  const centaur = (w: World, name: string) => {
    const m = member(w, name);
    m.character = { ...m.character, people: 'centaur', lineage: 'bison' };
  };

  it('rides only when everyone living does', () => {
    const w = world();
    ['Snag', 'Grukk', 'Lirael'].forEach((name, i) => mount(w, name, i));
    expect(travelForm(w, data)).toBe('foot');
    member(w, 'Fizzwick').dead = true;
    expect(travelForm(w, data)).toBe('elk');
    member(w, 'Fizzwick').dead = false;
    centaur(w, 'Fizzwick');
    expect(travelForm(w, data)).toBe('elk');
  });

  it('shows the animal under the first rider in the party’s order', () => {
    const w = world();
    w.members.forEach((m, i) => mount(w, m.character.name, i));
    const types = ['riding-goat', 'war-boar', 'riding-aurochs', 'riding-elk'];
    w.mounts.forEach((m, i) => (m.type = types[i] as string));
    expect(travelForm(w, data)).toBe('goat');
    // Neither a centaur nor the dead ride.
    const [first, second] = w.members;
    centaur(w, first?.character.name as string);
    w.mounts = w.mounts.filter((m) => m.rider !== first?.id);
    expect(travelForm(w, data)).toBe('boar');
    if (second) second.dead = true;
    expect(travelForm(w, data)).toBe('aurochs');
    w.members.reverse();
    expect(travelForm(w, data)).toBe('elk');
  });

  it('counts a ridden companion as the animal it looks most like, and a band of centaurs as on foot', () => {
    const w = world();
    for (const m of w.members) centaur(w, m.character.name);
    expect(travelForm(w, data)).toBe('foot');
    const ride = (type: string) => {
      member(w, 'Snag').companion = { type, ridden: true } as never;
      return travelForm(w, data);
    };
    expect(ride('wild-aurochs')).toBe('aurochs');
    expect(ride('bison')).toBe('bison');
    for (const [type, form] of [
      ['cave-bear', 'bear'],
      ['colossus-bear', 'bear'],
      ['dire-wolf', 'wolf'],
      ['saber-toothed-tiger', 'big-cat'],
      ['sand-drake', 'drake'],
      ['wild-tusker', 'boar'],
    ] as const)
      expect(ride(type), type).toBe(form);
  });
});
