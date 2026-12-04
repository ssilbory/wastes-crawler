// Chrome Wastes save slots. Slot 1 keeps the original single-save key.
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  parseWastesWorld,
  readWastesSlot,
  wastesWorldText,
  type WastesSlotSave,
} from '../../game/cwn/wastes/save.ts';

import { SLOTS, type Slot } from '../storage.ts';

const KEY = 'wastes-crawler.chrome.world';
const slotKey = (slot: Slot) => (slot === 1 ? KEY : `${KEY}.${slot}`);

const LAST = 'wastes-crawler.chrome.last-slot';

export function rememberWastesSlot(slot: Slot): void {
  try {
    localStorage.setItem(LAST, String(slot));
  } catch {
    // The campaign can still run when the browser cannot remember this preference.
  }
}

export function lastWastesSlot(): Slot | null {
  try {
    const last = Number(localStorage.getItem(LAST));
    const order = [...SLOTS].sort((a, b) => Number(b === last) - Number(a === last));
    return (
      order.find((slot) => {
        const world = loadWastesWorld(slot);
        return world && !world.over;
      }) ?? null
    );
  } catch {
    return null;
  }
}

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

/** Autosaves a slot's world; false when storage is unavailable or full. */
export function saveWastesWorld(slot: Slot, w: WastesWorld): boolean {
  try {
    localStorage.setItem(slotKey(slot), wastesWorldText(w));
    return true;
  } catch {
    return false;
  }
}

/**
 * Replaces a slot's save with a world, or deletes it for null, first keeping a save that can't be
 * read aside. A world isn't written when that copy fails; a delete goes ahead regardless. False
 * when the slot was left as it was.
 */
export function replaceWastesSlot(slot: Slot, w: WastesWorld | null): boolean {
  const key = slotKey(slot);
  const kept = keepUnreadable(key);
  try {
    if (w === null) localStorage.removeItem(key);
    else if (kept) localStorage.setItem(key, wastesWorldText(w));
    else return false;
    return true;
  } catch {
    return false;
  }
}

/** Copies an unreadable save to the first free '.unreadable.<n>' key unless one already holds it. */
function keepUnreadable(key: string): boolean {
  try {
    const text = localStorage.getItem(key);
    if (text === null || readWastesSlot(text).kind !== 'unreadable') return true;
    let n = 1;
    for (let old; (old = localStorage.getItem(`${key}.unreadable.${n}`)) !== null; n++)
      if (old === text) return true;
    localStorage.setItem(`${key}.unreadable.${n}`, text);
    return true;
  } catch {
    return false;
  }
}
