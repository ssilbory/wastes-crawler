// The Chrome Wastes game's save in browser storage, one slot under its own key.
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { parseWastesWorld, wastesWorldText } from '../../game/cwn/wastes/save.ts';

const KEY = 'wastes-crawler.chrome.world';

export function loadWastesWorld(): WastesWorld | null {
  try {
    return parseWastesWorld(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** False when storage is unavailable. */
export function saveWastesWorld(w: WastesWorld | null): boolean {
  try {
    if (w === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, wastesWorldText(w));
    return true;
  } catch {
    return false;
  }
}
