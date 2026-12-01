// Chrome Wastes save slots. Slot 1 keeps the original single-save key.
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  parseWastesWorld,
  readWastesSlot,
  wastesWorldToSave,
  type WastesSlotSave,
} from '../../game/cwn/wastes/save.ts';

import type { Slot } from '../storage.ts';

const KEY = 'wastes-crawler.chrome.world';
const slotKey = (slot: Slot) => (slot === 1 ? KEY : `${KEY}.${slot}`);

export function loadWastesWorld(slot: Slot): WastesWorld | null {
  try {
    return parseWastesWorld(localStorage.getItem(slotKey(slot)));
  } catch {
    return null;
  }
}

/** What a slot holds; empty when storage is unavailable. */
export function loadWastesSlot(slot: Slot): WastesSlotSave {
  try {
    return readWastesSlot(localStorage.getItem(slotKey(slot)));
  } catch {
    return { kind: 'empty' };
  }
}

/**
 * Saves a slot's world, or clears it for null, first keeping a save that can't be read aside under
 * a key of its own; false when storage is unavailable, leaving the slot as it was.
 */
export function saveWastesWorld(slot: Slot, w: WastesWorld | null): boolean {
  const key = slotKey(slot);
  try {
    const { text, backup } = wastesWorldToSave(localStorage.getItem(key), w);
    if (backup !== null) {
      // Each unreadable save gets a key of its own, so an earlier one is never overwritten.
      let n = 1;
      while (localStorage.getItem(`${key}.unreadable.${n}`) !== null) n += 1;
      localStorage.setItem(`${key}.unreadable.${n}`, backup);
    }
    if (text === null) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
