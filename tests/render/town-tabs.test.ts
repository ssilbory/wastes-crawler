import { describe, expect, it } from 'vitest';
import {
  ordersTab,
  shownTab,
  subTabs,
  tavernTabs,
  townTabs,
  type Welcome,
} from '../../src/render/town-tabs.ts';
import { world } from '../game/world/helpers.ts';

const keys = (welcome: Welcome, siege: string | null = null, small = false) =>
  townTabs(welcome, siege, small).map((t) => t.key);

describe('the town’s tabs (docs/rules-adaptation.md, Towns in Phase 6a)', () => {
  it('open every place, and only the inn and shop of a held town', () => {
    expect(keys('open')).toEqual([
      'quests',
      'services',
      'shop',
      'stable',
      'tavern',
      'training',
      'workshop',
      'craftsman',
      'alchemist',
      'wizard',
      'travel',
      'arena',
    ]);
    expect(keys('held')).toEqual(['services', 'shop']);
    expect(keys('shut')).toEqual([]);
    expect(keys('lost')).toEqual(['tavern']);
  });

  it('put the town itself first in a small window, and a siege next, with its dot', () => {
    expect(keys('held', null, true)).toEqual(['town', 'services', 'shop']);
    expect(keys('shut', 'holders to storm', true)).toEqual(['town', 'siege']);
    expect(townTabs('held', 'a side to take', false)[0]).toEqual({
      key: 'siege',
      label: 'Siege',
      due: 'a side to take',
    });
  });

  it('show the one asked for, or else the first place, or whatever there is', () => {
    const held = townTabs('held', 'a side to take', false);
    expect(shownTab(held, 'siege')).toBe('siege');
    // The siege's own tab never opens by itself.
    expect(shownTab(held, 'quests')).toBe('services');
    expect(shownTab(townTabs('shut', 'holders to storm', false), 'town')).toBe('siege');
    expect(shownTab([], 'quests')).toBeNull();
  });

  it('fall back to the town’s news in a small window, but to a lost party’s tavern', () => {
    expect(shownTab(townTabs('held', null, true), 'tavern')).toBe('town');
    expect(shownTab(townTabs('lost', null, true), 'shop')).toBe('tavern');
    expect(shownTab(townTabs('open', null, true), 'siege')).toBe('quests');
  });

  it('leave out what a place hasn’t got', () => {
    expect(subTabs({ inn: 'Inn', healer: false, crypt: 'Crypt' })).toEqual([
      { key: 'inn', label: 'Inn', due: null },
      { key: 'crypt', label: 'Crypt', due: null },
    ]);
  });

  it('list orders only while there are some, with a dot once one is ready', () => {
    expect(ordersTab([])).toEqual([]);
    expect(ordersTab([{ ready: false }])[0]?.due).toBeNull();
    expect(ordersTab([{ ready: false }, { ready: true }])[0]?.due).toBe('ready to collect');
  });

  it('start the tavern on new faces when no one is left, and mark a share owed', () => {
    const w = world();
    expect(tavernTabs(w).map((t) => t.key)).toEqual(['party', 'faces', 'hirelings', 'rumors']);
    expect(tavernTabs(w).every((t) => t.due === null)).toBe(true);
    w.members = [];
    w.lost = [{ id: 'char-00000001', name: 'Ulf' }];
    w.deadShares = [{ name: 'Oda', owed: 4 }];
    expect(tavernTabs(w).map((t) => t.key)).toEqual(['faces', 'lost', 'hirelings', 'rumors']);
    expect(tavernTabs(w).find((t) => t.key === 'hirelings')?.due).toBe('a share owed');
  });
});
