import { describe, expect, it } from 'vitest';
import { partyLoad } from '../../src/game/world/party-load.ts';
import { componentIcon } from '../../src/render/item-view.ts';
import { ladenView, stashView, weightText } from '../../src/render/stash-view.ts';
import { data, world } from '../game/world/helpers.ts';

describe('the party stash', () => {
  it('shows the purse, loot dice, and components by name', () => {
    const w = world();
    // The rations weigh on the stash too; this test weighs only what it puts in.
    w.rations = 0;
    expect(stashView(w, data)).toEqual({
      purse: `${w.purse} crowns`,
      lines: [],
      weight: 'Weighs 0 Stowed items',
    });
    const [a, b] = data.content.components;
    if (!a || !b) throw new Error('two components needed');
    Object.assign(w, {
      loot: [
        { count: 2, sides: 6 },
        { count: 1, sides: 8 },
      ],
      components: { [a.id]: 2, [b.id]: 1, 'lost-part': 1 },
    });
    const view = stashView(w, data);
    expect(view.weight).toBe('Weighs 5 Stowed items');
    const loot = view.lines.slice(0, 2);
    expect(loot).toEqual([
      {
        key: 'd6',
        name: 'd6 loot dice',
        icon: 'die',
        count: 2,
        load: 2,
        leave: { sides: 6, one: 'a d6' },
      },
      {
        key: 'd8',
        name: 'd8 loot die',
        icon: 'die',
        count: 1,
        load: 1,
        leave: { sides: 8, one: 'a d8' },
      },
    ]);
    const parts = view.lines.slice(2);
    expect(parts.map((l) => l.name)).toEqual([a.name, b.name, 'lost-part'].sort());
    expect(parts.find((l) => l.key === a.id)).toMatchObject({
      icon: componentIcon(a.type),
      count: 2,
      load: 1,
      leave: { component: a.id, one: a.name.toLowerCase() },
    });
    // A component the content has lost still shows, and can be left.
    expect(parts.find((l) => l.key === 'lost-part')).toMatchObject({ icon: 'sack', load: 0.5 });
  });

  it('shows the rations’ weight as a line that can’t be left', () => {
    const w = world();
    w.loot = [{ count: 1, sides: 6 }];
    w.rations = 12;
    expect(stashView(w, data).lines[1]).toEqual({
      key: 'rations',
      name: 'Rations (d12 left)',
      icon: 'rations',
      count: 1,
      load: 4,
      leave: null,
    });
  });

  it('says how far past its limits the party is', () => {
    expect(weightText({ weight: 1, shares: {}, overflow: 0 })).toBe('Weighs 1 Stowed item');
    expect(weightText({ weight: 40, shares: {}, overflow: 2.5 })).toBe(
      'Weighs 40 Stowed items; the party is too heavy by 2.5',
    );
  });

  it('says how far a pickup leaves the party too heavy, and what it brought', () => {
    const w = world();
    w.rations = 0;
    expect(ladenView(w, data)).toBeNull();
    w.laden = { dice: [6, 6, 12], components: ['beast-hide'], owe: 999, shared: [] };
    // Carrying nothing, the party isn't too heavy, whatever the pickup was.
    expect(ladenView(w, data)).toBeNull();
    w.loot = [{ count: 200, sides: 4 }];
    const by = partyLoad(w, data).overflow;
    expect(ladenView(w, data)).toEqual({
      over: `The party is too heavy by ${by}.`,
      fresh: '1d12 + 2d6, beast hide',
    });
    w.laden = { dice: [], components: [], owe: by - 1, shared: [] };
    const more = ladenView(w, data);
    expect(more?.over).toBe(`The party is too heavy by ${by - 1} more than before the pickup.`);
    expect(more?.fresh).toBe('nothing');
  });
});
