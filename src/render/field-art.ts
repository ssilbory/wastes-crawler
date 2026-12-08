// Small figures for the fight's field (src/render/cwn-field.ts), on a 24 by 24 box standing on
// y = 22; vehicles use the chase strip's silhouettes (chase-art.ts).

export type FigureArt =
  'crew' | 'person' | 'drone' | 'crawler' | 'submersible' | 'machine' | 'spirit';

export const FIELD_ART: Record<FigureArt, string> = {
  crew: 'M8,7V4L10,2H15L17,4V8H14L13,10H9Z M7,10H16L20,13L19,17H16L15,22H12V17H11L10,22H7L7,16H4V11H6Z',
  person:
    'M8.5,5a3.5,3.5 0 1,0 7,0a3.5,3.5 0 1,0 -7,0Z M7,10 L17,10 L18,17 L15,17 L14.5,22 L9.5,22 L9,17 L6,17 Z',
  drone: 'M1,6H8V8H5V10H9L11,8H14L16,10H19V8H16V6H23V8H21V13H17L15,17H9L7,13H3V8H1Z',
  crawler: 'M5,12L8,8H16L20,13H22V18L19,21H5L2,18V14Z M7,16H17V18H7Z',
  submersible: 'M3,12H6L8,8H15L17,10H20L23,13L19,17H7L4,15H1V9H3Z M9,12H15V14H9Z',
  machine:
    'M5,8 L19,8 L19,17 L5,17 Z M8,4 L16,4 L16,8 L8,8 Z M6,17 L9,17 L9,22 L6,22 Z M15,17 L18,17 L18,22 L15,22 Z',
  spirit: 'M12,2 C18,6 18,14 14,18 C13,20 15,22 12,22 C9,22 11,20 10,18 C6,14 6,6 12,2 Z',
};

export const FIELD_TRIM: Partial<Record<FigureArt, string>> = {
  crew: 'M9,5H16V6H9Z M8,12H15V14H8Z M5,12H6V15H5Z',
  drone: 'M10,11H14V13H10Z M4,7H6V8H4Z M18,7H20V8H18Z',
  crawler: 'M10,9H14V11H10Z M6,17H18V18H6Z',
  submersible: 'M14,10H17V12H14Z M7,15H17V16H7Z',
};
