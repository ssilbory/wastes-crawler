// Small figures for the fight's field (src/render/cwn-field.ts), on a 24 by 24 box standing on
// y = 22; vehicles use the chase strip's silhouettes (chase-art.ts).

export type FigureArt = 'person' | 'drone' | 'machine' | 'spirit';

export const FIELD_ART: Record<FigureArt, string> = {
  person:
    'M8.5,5a3.5,3.5 0 1,0 7,0a3.5,3.5 0 1,0 -7,0Z M7,10 L17,10 L18,17 L15,17 L14.5,22 L9.5,22 L9,17 L6,17 Z',
  drone:
    'M4,10 L20,10 L20,13 L4,13 Z M1,7.5 L8,7.5 L8,9 L1,9 Z M16,7.5 L23,7.5 L23,9 L16,9 Z M9,13 L15,13 L14,17 L10,17 Z',
  machine:
    'M5,8 L19,8 L19,17 L5,17 Z M8,4 L16,4 L16,8 L8,8 Z M6,17 L9,17 L9,22 L6,22 Z M15,17 L18,17 L18,22 L15,22 Z',
  spirit: 'M12,2 C18,6 18,14 14,18 C13,20 15,22 12,22 C9,22 11,20 10,18 C6,14 6,6 12,2 Z',
};
