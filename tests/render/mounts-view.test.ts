import { describe, expect, it } from 'vitest';
import {
  buyMount,
  releaseMount,
  releaseProblem,
  riderProblem,
  setRider,
} from '../../src/game/world/mounts.ts';
import { parseWorld, serializeWorld } from '../../src/game/world/save.ts';
import type { Member, Mount, World } from '../../src/game/world/types.ts';
import { lineDetail } from '../../src/render/inventory-view.ts';
import { animalGroups, riderChoices, type AnimalView } from '../../src/render/mounts-view.ts';
import { data, encounter, member, world } from '../game/world/helpers.ts';

/** The starters with one of every animal, in the data's order. */
function stable(): World {
  const w = world();
  w.purse = 50_000;
  for (const t of data.content.mountRules.mounts)
    expect(buyMount(w, data, t.id)).toEqual({ ok: true });
  return w;
}
const mount = (w: World, name: string): Mount => {
  const m = w.mounts.find((x) => x.name === name);
  if (!m) throw new Error(`no ${name}`);
  return m;
};
const card = (w: World, name: string): AnimalView => {
  const a = animalGroups(w, data)
    .flatMap((g) => g.animals)
    .find((x) => x.name === name);
  if (!a) throw new Error(`no card for ${name}`);
  return a;
};
const water = (quantity: number) => [
  { id: 'waterskin-one-gallon', quantity, location: 'stowed' as const },
];
const rides = (m: Member) => {
  m.companion = {
    ...(m.companion as NonNullable<Member['companion']>),
    name: 'Bramble',
    ridden: true,
  };
};

describe('the party’s animals', () => {
  it('groups those that wait outside, then those that go underground', () => {
    const w = stable();
    const groups = animalGroups(w, data);
    expect(groups.map((g) => [g.title, g.animals.map((a) => a.role)])).toEqual([
      ['Waits outside', ['riding mount', 'riding mount', 'riding mount', 'war mount']],
      ['Goes underground', ['pack beast']],
    ]);
    expect(groups.map((g) => g.note)).toEqual(['Stays above ground.', 'Takes an NPC slot.']);
    expect(groups[1]?.animals[0]?.saddle).toBeNull();
    w.dungeon = {} as World['dungeon'];
    expect(animalGroups(w, data)[0]?.note).toBe('The mounts wait at the entrance.');
  });

  it('leaves out an empty group, and other companions', () => {
    const w = stable();
    w.mounts = [];
    expect(animalGroups(w, data).map((g) => g.title)).toEqual(['Goes underground']);
    w.npcs = w.npcs.map((n) => ({ ...n, kind: 'hireling' }) as typeof n);
    expect(animalGroups(w, data)).toEqual([]);
  });

  it('shows the load against what it can carry, ridden and unridden', () => {
    const w = stable();
    const elk = mount(w, 'Riding Elk');
    elk.inventory = water(2);
    expect(card(w, 'Riding Elk').bar).toMatchObject({ text: '2 of 20, 18 free', over: null });
    setRider(w, data, elk.id, member(w, 'Grukk').id);
    expect(card(w, 'Riding Elk')).toMatchObject({
      bar: { text: '2 of 5, 3 free', own: 40, limit: null },
      saddle: { rider: { name: 'Grukk' } },
    });
    // A rider raised from the dead is back on an animal loaded in the meantime.
    elk.inventory = water(8);
    expect(card(w, 'Riding Elk').bar).toMatchObject({ text: '8 of 5', over: 'Overloaded by 3' });
    member(w, 'Grukk').dead = true;
    expect(card(w, 'Riding Elk')).toMatchObject({
      bar: { text: '8 of 20, 12 free' },
      saddle: { rider: null },
    });
    expect(card(w, 'Pack Bison').bar.text).toBe('0 of 30, 30 free');
  });

  it('lists what it carries in the order of an inventory, with the numbers', () => {
    const w = stable();
    const elk = mount(w, 'Riding Elk');
    elk.inventory = [...water(1), { id: 'sword-long', quantity: 1, location: 'readied', bonus: 1 }];
    const { lines } = card(w, 'Riding Elk');
    expect(lines.map((l) => [l.index, l.name, l.encumbrance])).toEqual([
      [1, 'Sword, Long +1', 1],
      [0, expect.stringContaining('Waterskin'), 1],
    ]);
    expect(lines.map(lineDetail)).toEqual([expect.stringMatching(/^Magic · 1d8\+1 damage/), '']);
  });

  it('is hurt at half its hit points, badly at a quarter, and whole once healed', () => {
    const w = stable();
    const elk = mount(w, 'Riding Elk');
    const at = (hp: number) => {
      Object.assign(elk, { hp, maxHp: 200 });
      return card(w, 'Riding Elk').health;
    };
    expect([200, 101, 100, 51, 50, 1].map(at)).toEqual([
      'fine',
      'fine',
      'hurt',
      'hurt',
      'low',
      'low',
    ]);
    expect(at(200)).toBe('fine');
  });
});

describe('who can ride', () => {
  /** Every choice's reason, which must be what setRider then says on a copy of the same world. */
  function choices(w: World, id: string) {
    const before = serializeWorld(w);
    const found = riderChoices(w, data, id);
    expect(serializeWorld(w)).toBe(before);
    for (const c of found) {
      const loaded = parseWorld(before, data);
      if (!loaded.ok) throw new Error(loaded.errors.join());
      const copy = loaded.world;
      const r = setRider(copy, data, id, c.id);
      expect(r.ok ? null : r.reason).toBe(c.problem);
      const rider = copy.mounts.find((m) => m.id === id)?.rider;
      expect(rider).toBe(r.ok || c.riding ? c.id : w.mounts.find((m) => m.id === id)?.rider);
    }
    return Object.fromEntries(found.map((c) => [c.name, c]));
  }

  it('gives each reason as setRider does, and changes nothing by asking', () => {
    const w = stable();
    const goat = mount(w, 'Riding Goat');
    const elk = mount(w, 'Riding Elk');
    const snag = member(w, 'Snag');
    const grukk = member(w, 'Grukk');
    setRider(w, data, elk.id, snag.id);
    expect(choices(w, goat.id)).toMatchObject({
      Snag: { problem: null, riding: false, on: 'Riding Elk' },
      Grukk: { problem: "Riding Goat can't carry Grukk.", on: null },
      Fizzwick: { problem: null, on: null },
    });
    expect(choices(w, elk.id)).toMatchObject({ Snag: { riding: true, on: null, problem: null } });

    grukk.character = { ...grukk.character, people: 'centaur', lineage: 'bison' };
    expect(choices(w, elk.id)['Grukk']?.problem).toBe('Grukk is a centaur and rides no one.');
    goat.inventory = water(4);
    expect(choices(w, goat.id)['Fizzwick']?.problem).toBe(
      'Riding Goat carries too much to take a rider; lighten it to 3.',
    );
    member(w, 'Fizzwick').dead = true;
    expect(choices(w, goat.id)).not.toHaveProperty('Fizzwick');
  });

  it('has nothing against the one in the saddle, however the animal is loaded', () => {
    const w = stable();
    const goat = mount(w, 'Riding Goat');
    expect(setRider(w, data, goat.id, member(w, 'Snag').id)).toEqual({ ok: true });
    goat.inventory = water(4);
    const snag = () => riderChoices(w, data, goat.id).find((c) => c.name === 'Snag');
    expect(snag()).toMatchObject({ riding: true, on: null, problem: null });
    w.dungeon = {} as World['dungeon'];
    expect(snag()).toMatchObject({ riding: true, problem: 'The mounts wait at the entrance.' });
  });

  it('refuses the rider of a companion, by its name', () => {
    const w = stable();
    const snag = member(w, 'Snag');
    rides(snag);
    const goat = mount(w, 'Riding Goat');
    const reason = 'Snag rides Bramble; get down first.';
    expect(riderChoices(w, data, goat.id)[0]).toMatchObject({ name: 'Snag', problem: reason });
    expect(setRider(w, data, goat.id, snag.id)).toEqual({ ok: false, reason });
  });

  it('is refused as a whole in an encounter or a dungeon', () => {
    const w = stable();
    const { id } = mount(w, 'Riding Goat');
    w.encounter = encounter([['thug-or-militia']]);
    expect(riderProblem(w, data, id, null)).toBe('Settle the encounter first.');
    expect(new Set(riderChoices(w, data, id).map((c) => c.problem)).size).toBe(1);
    w.encounter = null;
    w.dungeon = {} as World['dungeon'];
    expect(riderProblem(w, data, id, null)).toBe('The mounts wait at the entrance.');
    expect(riderChoices(w, data, id)[0]?.problem).toBe('The mounts wait at the entrance.');
    w.dungeon = null;
    expect(riderProblem(w, data, id, null)).toBeNull();
    expect(() => riderProblem(w, data, 'mount-9', null)).toThrow('no mount mount-9');
    expect(() => riderProblem(w, data, id, 'nobody')).toThrow('no living member nobody');
  });

  it('says why an animal can’t be set loose, as releaseMount does', () => {
    const w = stable();
    const goat = mount(w, 'Riding Goat');
    const pack = w.npcs[0] as World['npcs'][number];
    const same = (id: string, reason: string) => {
      const before = serializeWorld(w);
      expect(releaseProblem(w, id)).toBe(reason);
      expect(releaseMount(w, data, id)).toEqual({ ok: false, reason });
      expect(serializeWorld(w)).toBe(before);
    };
    goat.inventory = water(1);
    pack.inventory = water(1);
    same(goat.id, "Take Riding Goat's load first.");
    same(pack.id, "Take Pack Bison's load first.");
    w.encounter = encounter([['thug-or-militia']]);
    same(goat.id, 'Settle the encounter first.');
    pack.inventory = [];
    expect(releaseProblem(w, pack.id)).toBeNull();
  });
});
