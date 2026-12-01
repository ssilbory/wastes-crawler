// Chrome Wastes save slots. Slot 1 keeps the original single-save key.
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { parseWastesWorld, wastesWorldText } from '../../game/cwn/wastes/save.ts';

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

/** False when storage is unavailable. */
export function saveWastesWorld(slot: Slot, w: WastesWorld | null): boolean {
  try {
    if (w === null) localStorage.removeItem(slotKey(slot));
    else localStorage.setItem(slotKey(slot), wastesWorldText(w));
    return true;
  } catch {
    return false;
  }
}
