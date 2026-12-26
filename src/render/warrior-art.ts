import { cut, fill, line, personParts, ring, type PersonView } from './figure-art.ts';

const armed = (held: PersonView['held'], garb: PersonView['garb'] = 'armor', shield = false) =>
  personParts({ kind: 'person', body: 'standard', head: 'plain', garb, held, shield });

const pointed = fill('M19,9L10,5L17,13L23,14L31,12L38,5L29,9Z');
const crown = fill('M15,1L21,5L24,0L27,5L33,1L30,9H18Z');
const sword = [fill('M34,22L39,6L44,1L44,9L37,23Z'), line('M31,20L41,23', 2.4)];
const cape = fill('M16,15L5,40L16,36L21,41L29,35L38,39L31,16Z');
const tusks = [
  pointed,
  fill('M13,15L18,9L30,9L35,15L29,21H19Z'),
  cut('M18,11L21,16H27L30,11M20,8H28', 2),
];
const pelt = [
  fill('M17,17L12,12L18,12L18,3L24,7L31,3L30,12L36,13L31,18L28,16L24,21L20,16Z'),
  cut('M19,9L21,10M27,10L29,9M22,14H26', 2),
];
const giant = [
  fill(
    'M6,18L15,13H33L42,18L45,35L39,38L34,25L31,32L37,46H27L24,36L21,46H11L17,32L14,25L9,38L3,35Z',
  ),
  cut('M15,20L24,26L33,20M17,30H31', 2),
];

export const WARRIORS = {
  paladin: () => [
    ...armed('blade'),
    ...sword,
    fill('M13,13L11,3L20,10L24,15L29,10L36,3L34,14L24,20Z'),
    fill('M4,18H20V31L12,39L4,31Z'),
    cut('M8,24H16M12,21V32M20,8H28', 2),
  ],
  swordsman: () => [...armed('blade', 'armor', true), ...sword, cut('M20,8H28', 2)],
  halberdier: () => [
    ...armed('polearm'),
    fill('M32,11L43,5L46,18L38,14L35,20ZM18,5L12,11H31L25,3Z'),
    cut('M19,8H27', 2),
  ],
  champion: () => [cape, ...armed('great'), ...sword, crown, cut('M20,10H28M18,19L24,24L30,19', 2)],
  'crowned-knight': () => [
    cape,
    ...armed('blade', 'armor', true),
    ...sword,
    crown,
    cut('M20,10H28', 2),
  ],
  raider: () => [
    ...armed('spear', 'cloak'),
    fill('M15,10L19,4H28L31,13L18,17L5,12L17,12Z'),
    cut('M19,9H28M20,17L28,24', 2),
    fill('M35,1L39,9H31Z'),
  ],
  ranger: () => [
    ...armed('spear', 'cloak'),
    fill('M14,14L23,2L31,14ZM17,19L6,37L21,33Z'),
    cut('M19,10H27', 2),
  ],
  acolyte: () => [
    ...armed('spear', 'robe'),
    cut('M20,10H28M19,16L24,22L29,16', 2),
    fill('M35,5L44,8L35,14Z'),
  ],
  'goblin-sentry': () => [
    fill('M14,18L7,12L17,15L23,10L30,15L34,12L30,20L27,24L31,46H25L22,36L19,46H13L17,24Z'),
    line('M26,24L36,30M36,45V9', 2.6),
    fill('M36,3L40,12H32Z'),
    fill(ring(13, 29, 8)),
    cut(ring(13, 29, 5) + 'M18,18H26', 2),
  ],
  'orc-guard': () => [...armed('spear', 'armor', true), ...tusks, fill('M35,1L40,9H31Z')],
  'orc-captain': () => [...armed('polearm'), ...tusks, fill('M35,7L44,3L46,16L35,12Z')],
  'orc-axeman': () => [...armed('axe'), ...tusks, fill('M36,8L45,5L46,18L36,14Z')],
  gnoll: () => [
    ...armed('axe', 'cloak'),
    ...pelt,
    fill('M36,8L45,5L46,18L36,14Z'),
    line('M16,31Q8,38 4,29', 3),
  ],
  'gnoll-chief': () => [...armed('blade'), ...sword, ...pelt, crown, line('M16,31Q8,38 4,29', 3)],
  werewolf: () => [
    fill(
      'M13,15L20,10L30,12L37,20L33,30L39,36L34,46H25L31,40L27,35L21,34L16,44H6L13,39L16,29L11,25Z',
    ),
    fill('M1,13L10,9L9,1L16,6L22,2L20,14L12,20L9,17L3,18Z'),
    line('M29,18L39,15L42,9M17,21L8,25L6,30M33,30Q43,37 45,23', 4),
    line('M41,10L38,4M42,10L43,3M43,10L47,6M6,29L1,32M6,30L4,36M7,30L9,36', 2),
    cut('M9,11H12M3,15H9M21,18L25,24M26,16L30,22', 2),
  ],
  'hare-folk': () => [
    fill(
      'M15,0L22,6L23,14L28,3L34,0L29,14L32,19L27,23L31,34L38,45H28L23,37L20,45H9L16,34L20,23L15,18Z',
    ),
    line('M19,24L9,31L6,24M29,24L38,30L42,22', 3),
    cut('M19,17H21M26,17H28', 2),
  ],
  shaman: () => [
    ...armed('staff', 'robe'),
    fill('M20,9L12,7L9,1L17,5L14,1L24,7L33,1L30,10Z'),
    cut('M20,11H28M18,17L24,23L30,17', 2),
    fill('M35,4L43,1L39,12L35,16Z'),
  ],
  sorcerer: () => [
    ...armed('dagger', 'robe'),
    fill('M12,11L19,7L28,1L30,8L36,11Z'),
    line('M14,27L8,19', 3),
    fill(ring(7, 13, 5)),
    cut(ring(7, 13, 2.5) + 'M20,13H27', 1.7),
  ],
  cyclops: () => [...giant, fill(ring(24, 10, 8)), cut(ring(24, 9, 3.5), 2.4)],
  ettin: () => [
    ...giant,
    fill(ring(16, 10, 6) + ring(32, 10, 6)),
    cut('M13,9H19M29,9H35', 2),
    line('M7,35L3,14M41,35L45,14', 4),
  ],
  yeti: () => [
    ...giant,
    fill(
      'M5,23L6,11L13,13L16,5L20,7L24,1L28,6L34,4L37,12L43,10L42,24L31,16L27,22L23,18L19,22L15,16Z',
    ),
    cut('M17,10L21,11M26,11L30,10M21,15H27', 2),
  ],
};
