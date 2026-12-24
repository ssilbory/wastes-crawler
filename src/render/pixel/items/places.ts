// The marker for where gear is carried: a torso for worn, an open hand for readied, a pack for
// stowed, and a chest for the party stash. The words are always beside it.
import type { ItemLocation } from '../../../data/schemas/index.ts';
import { MATERIAL } from '../character/inks.ts';
import { tilePixels } from '../tile.ts';

export const MARKER = 12;
export type Place = ItemLocation | 'stash';

const SHAPES: Record<Place, readonly string[]> = {
  worn: [
    '.HHH..HHG.',
    'HHHHHHHHGG',
    'HHHHHHHHGG',
    'HH.HHHG.GG',
    'HH.HHHG.GG',
    '...HHHG...',
    '...HHHG...',
    '...HHHG...',
    '...HHGG...',
    '...HGGG...',
  ],
  readied: [
    '....H.....',
    '..H.H.H...',
    '..H.H.H.G.',
    '..H.H.H.G.',
    'H.H.H.H.G.',
    'HHHHHHHHG.',
    '.HHHHHHHG.',
    '.HHHHHHGG.',
    '..HHHHGG..',
    '..HHHGGG..',
    '..HHHGGG..',
  ],
  stowed: [
    '...HHHG...',
    '...H..G...',
    '.HHHHHHHG.',
    'HHHHHHHHGG',
    'HHHHHHHHGG',
    'G...GG...G',
    'HHHHGGHHGG',
    'HHHHHHHHGG',
    'HHHHHHHHGG',
    'HHHHHHHGGG',
    '.GGGGGGGG.',
  ],
  stash: [
    '..HHHHHGG..',
    '.HHHHHHHGG.',
    'HHHHHHHHHGG',
    'G...HHG...G',
    'HHHHG.GHHGG',
    'HHHHHHGHHGG',
    'HHHHHHHHHGG',
    'HHHHHHHHHGG',
    'GGGGGGGGGGG',
  ],
};

export const placePixels = (place: Place) => tilePixels(MARKER, SHAPES[place], MATERIAL);
