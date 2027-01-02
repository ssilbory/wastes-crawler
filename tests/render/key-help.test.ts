import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../src/game/settings.ts';
import { ORDER_KEYS } from '../../src/render/cwn-commands.ts';
import { FOOT_KEYS } from '../../src/render/foot/foot-orders.ts';
import {
  CHROME_FIGHT_KEYS,
  chromeFightKey,
  CHROME_MAP_KEYS,
  crawlKeys,
  dungeonKeys,
  FIGHT_KEYS,
  FOOT_FIGHT_KEYS,
  footFightKey,
  MAP_KEYS,
} from '../../src/render/key-help.ts';
import { stepCursor } from '../../src/render/map-cursor.ts';
import { ACTION_NAMES, keyLabel } from '../../src/render/settings-view.ts';
import { data } from '../game/world/helpers.ts';

describe('key help', () => {
  it('lists the map and fight keys, each ending with how to show them', () => {
    expect(MAP_KEYS.map((r) => r.keys)).toEqual([
      'G',
      'H',
      'C',
      'Q',
      'T',
      'Space',
      'Arrow keys',
      'Enter',
      '?',
    ]);
    expect(FIGHT_KEYS.map((r) => r.keys)).toEqual([
      '1 to 9',
      'Up or Down',
      'Left or Right',
      'Page Up or Page Down',
      'Enter',
      'Backspace',
      'D',
      '?',
    ]);
    expect(FIGHT_KEYS.at(-1)).toEqual({ keys: '?', does: 'Show these keys' });
  });

  it('lists the dungeon keys as the settings bind them', () => {
    const settings = defaultSettings(data);
    const rows = dungeonKeys(settings);
    expect(rows[0]).toEqual({
      keys: settings.keys.forward.map(keyLabel).join(' or '),
      does: 'Forward',
    });
    const unbound = dungeonKeys({ keys: { ...settings.keys, search: [] } });
    expect(unbound.find((r) => r.does === 'Search')?.keys).toBe('Not set');
    expect(rows.at(-2)?.keys).toBe('Click the map');
    expect(rows.at(-1)?.keys).toBe('?');
  });
});

describe('Chrome key help', () => {
  it('lists the wastes map keys the hex map answers to', () => {
    expect(CHROME_MAP_KEYS.map((r) => r.keys)).toEqual(['Arrow keys', 'Enter or Space', '?']);
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
      expect(stepCursor({ col: 1, row: 1 }, key, { width: 3, height: 3 })).not.toBeNull();
  });

  it('lists the crawl keys as the settings bind them, without Search', () => {
    const settings = defaultSettings(data);
    const rows = crawlKeys(settings);
    expect(rows.map((r) => r.does)).toEqual([
      ...Object.values(ACTION_NAMES).filter((n) => n !== 'Search'),
      'Walk to a square already seen; any key stops the walk',
      'Show these keys',
    ]);
    expect(rows[0]?.keys).toBe(settings.keys.forward.map(keyLabel).join(' or '));
    expect(crawlKeys({ keys: { ...settings.keys, stairs: [] } }).at(-3)?.keys).toBe('Not set');
  });

  it('numbers the fight keys from the orders the Combat tab numbers', () => {
    expect(ORDER_KEYS).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
    expect(CHROME_FIGHT_KEYS.map((r) => r.keys)).toEqual([
      '1 to 9, 0',
      'Up and Down arrows',
      'Left and Right arrows',
      'D',
      'W',
      '?',
    ]);
  });

  it('lists every key the fight answers to, and no other', () => {
    const printable = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
    const named = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Backspace'];
    const answered = [...printable, ...named].filter((k) => chromeFightKey(k) !== null);
    expect(answered.sort()).toEqual(
      [
        ...ORDER_KEYS,
        ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'D', 'd', 'W', 'w'],
      ].sort(),
    );
    ORDER_KEYS.forEach((k, order) => expect(chromeFightKey(k)).toEqual({ order }));
    expect(chromeFightKey('ArrowLeft')).toEqual({ flip: -1 });
    expect(chromeFightKey('ArrowRight')).toEqual({ flip: 1 });
    expect(chromeFightKey('ArrowUp')).toEqual({ weapon: -1 });
    expect(chromeFightKey('ArrowDown')).toEqual({ weapon: 1 });
    expect(chromeFightKey('d')).toEqual({ turn: 'done' });
    expect(chromeFightKey('W')).toEqual({ turn: 'wait' });
    const [orders, weapons, flips, done, wait] = CHROME_FIGHT_KEYS;
    expect(orders?.does).toMatch(/numbered order/);
    expect(weapons?.does).toBe('Pick the previous or next weapon');
    expect(flips?.does).toBe('Flip to the previous or next of the crew');
    expect(done?.does).toMatch(/^Done:/);
    expect(wait?.does).toMatch(/^Wait:/);
  });
});

describe('the keys of a Chrome fight on foot', () => {
  it('has one for each order, and for the target, More, the weapon, the crew, and the turn', () => {
    for (const key of Object.values(FOOT_KEYS)) expect(footFightKey(key)).toEqual({ order: key });
    expect(new Set(Object.values(FOOT_KEYS)).size).toBe(Object.keys(FOOT_KEYS).length);
    expect(footFightKey('R')).toEqual({ order: 'r' });
    expect(footFightKey('T')).toEqual({ target: 1 });
    expect(footFightKey('m')).toEqual({ more: true });
    expect(footFightKey('ArrowUp')).toEqual({ weapon: -1 });
    expect(footFightKey('ArrowRight')).toEqual({ flip: 1 });
    expect(footFightKey('d')).toEqual({ turn: 'done' });
    expect(footFightKey('x')).toBeNull();
  });

  it('lists every one of them', () => {
    const listed = FOOT_FIGHT_KEYS.map((r) => r.keys)
      .join(' ')
      .toLowerCase();
    for (const key of [...Object.values(FOOT_KEYS), 't', 'm', 'd', 'w', '?'])
      expect(listed.split(' ')).toContain(key);
  });
});
