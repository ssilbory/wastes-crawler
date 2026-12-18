// What a split crew's player has been told: the parked rig's bad nights, and play moving to it after
// the party is lost. Kept in the save, so news is told once.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';

/** The player has read the news from the parked rig. */
export function readRigNews(w: WastesWorld): null {
  if (w.away) w.away.newsRead = w.day;
  return null;
}

/** The player has read how play came to the rig. */
export function readHandover(w: WastesWorld): null {
  w.handover = null;
  return null;
}
