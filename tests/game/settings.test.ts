import { describe, expect, it } from 'vitest';
import {
  actionForKey,
  defaultSettings,
  normalKey,
  bindable,
  parseSettings,
  rebind,
  roundDelay,
  serializeSettings,
  soundCue,
  tellDelay,
  unbind,
} from '../../src/game/settings.ts';
import { ACTION_NAMES, keyLabel } from '../../src/render/settings-view.ts';
import { data } from './world/helpers.ts';

describe('settings (docs/plan.md, Phase 11)', () => {
  it('start from the defaults: sound off, instant combat, normal text', () => {
    const s = defaultSettings(data);
    expect(s).toMatchObject({ sound: { on: false }, combatSpeed: 'instant', textSize: 'normal' });
    expect(s.tellFoesTurn).toBe(true);
    expect(parseSettings(null, data)).toEqual(s);
    expect(parseSettings('{', data)).toEqual(s);
    expect(parseSettings('{"version":2}', data)).toEqual(s);
    const quiet = {
      ...s,
      sound: { on: true, volume: 0.2 },
      tellFoesTurn: false,
      wideOverlandMaps: true,
      finerMapZoom: true,
    };
    expect(parseSettings(serializeSettings(quiet), data)).toEqual(quiet);
    // Settings stored before the graphics and torch choices take pixel art and a normal flicker.
    const older: Partial<typeof s> = { ...s };
    delete older.graphics;
    delete older.flicker;
    delete older.tellFoesTurn;
    delete older.wideOverlandMaps;
    delete older.finerMapZoom;
    expect(parseSettings(JSON.stringify(older), data)).toMatchObject({
      graphics: 'pixel',
      flicker: 'normal',
      tellFoesTurn: data.content.settingsDefaults.settings.tellFoesTurn,
      wideOverlandMaps: false,
      finerMapZoom: false,
    });
    // The defaults themselves are never changed.
    s.keys.forward.push('x');
    expect(defaultSettings(data).keys.forward).toEqual(['w', 'ArrowUp']);
  });

  it('give actions added since they were stored their default keys, unless already bound', () => {
    const s = defaultSettings(data);
    expect(actionForKey(s, ' ')).toBe('stairs');
    const older: Partial<typeof s.keys> = { ...s.keys };
    delete older.stairs;
    const stored = (keys: object) => serializeSettings({ ...s, keys } as typeof s);
    expect(parseSettings(stored(older), data).keys.stairs).toEqual([' ']);
    // A stored binding of Space keeps it.
    const spaced = { ...older, search: ['f', ' '] };
    expect(parseSettings(stored(spaced), data).keys).toMatchObject({
      search: ['f', ' '],
      stairs: [],
    });
    expect(parseSettings('{"keys":null}', data)).toEqual(s);
    expect(ACTION_NAMES.stairs).toBe('Take the stairs');
    expect(keyLabel(' ')).toBe('Space');
  });

  it('find the action for a key, letters in either case', () => {
    const s = defaultSettings(data);
    expect(actionForKey(s, 'W')).toBe('forward');
    expect(actionForKey(s, 'ArrowLeft')).toBe('turn-left');
    expect(actionForKey(s, 'f')).toBe('search');
    expect(actionForKey(s, 'z')).toBeNull();
    expect(normalKey('Q')).toBe('q');
  });

  it('rebind a key, taking it from any other action', () => {
    const s = defaultSettings(data);
    const t = rebind(s, 'search', 0, 'W');
    expect(t.keys.search).toEqual(['w']);
    expect(t.keys.forward).toEqual(['ArrowUp']);
    const u = rebind(t, 'step-left', 1, 'z');
    expect(u.keys['step-left']).toEqual(['q', 'z']);
    expect(unbind(u, 'step-left', 0).keys['step-left']).toEqual(['z']);
    expect(s.keys.forward).toEqual(['w', 'ArrowUp']);
  });

  it('never bind Tab, Enter, Escape, or a lone modifier, and drop any stored', () => {
    const s = defaultSettings(data);
    for (const key of ['Tab', 'Enter', 'Escape', 'Shift', 'Control', 'Alt', 'Meta']) {
      expect(bindable(key)).toBe(false);
      expect(rebind(s, 'search', 0, key)).toBe(s);
    }
    expect(bindable('f')).toBe(true);
    const stored = { ...s, keys: { ...s.keys, search: ['Enter', 'f'] } };
    expect(parseSettings(serializeSettings(stored), data).keys.search).toEqual(['f']);
  });

  it('give each combat speed its delay, and each cue its notes', () => {
    const s = defaultSettings(data);
    expect(roundDelay(data, s)).toBe(0);
    expect(roundDelay(data, { ...s, combatSpeed: 'slow' })).toBe(1200);
    // Each attack of a told turn shows for two of them, at the normal speed when that is instant.
    const told = (combatSpeed: typeof s.combatSpeed, tellFoesTurn = true) =>
      tellDelay(data, { ...s, combatSpeed, tellFoesTurn });
    expect(told('instant')).toBe(1200);
    expect([told('fast'), told('normal'), told('slow')]).toEqual([500, 1200, 2400]);
    expect([told('instant', false), told('slow', false)]).toEqual([0, 0]);
    expect(soundCue(data, 'step').notes).toHaveLength(1);
    expect(() => soundCue(data, 'kazoo')).toThrow('unknown sound cue kazoo');
  });

  it('label keys and actions', () => {
    expect(keyLabel('ArrowUp')).toBe('↑');
    expect(keyLabel(' ')).toBe('Space');
    expect(keyLabel('q')).toBe('Q');
    expect(keyLabel('Enter')).toBe('Enter');
    expect(ACTION_NAMES['step-left']).toBe('Step left');
  });
});
