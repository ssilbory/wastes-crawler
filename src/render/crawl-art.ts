import { cut, fill, line, ring, type Part } from './figure-art.ts';

const pistol = [line('M30,17L35,23L39,17', 3.6), fill('M36,13H47V17H41L40,21H37Z')];
const rifle = [
  fill('M5,20L13,22L32,17H41V21L29,23L30,28H26L24,24L13,26L6,29Z'),
  line('M39,19L46,18', 2.6),
  line('M24,16L30,15', 2.6),
  cut('M13,22L32,17M12,27L22,24', 1.6),
];
const visor = [fill('M17,11V6L20,3H28L31,6V11Z'), cut('M19,8H29', 2.2)];
const plates = [
  fill('M9,18L12,12L21,14L24,17L27,14L36,12L39,18L31,20H16Z'),
  cut('M14,16L20,18M28,18L34,16', 1.8),
];
const tusks = [
  fill('M18,7L12,4L17,12L24,15L31,12L36,4L30,7L28,4H20Z'),
  cut('M19,10L21,13H27L29,10', 2),
];
const headset = [
  fill('M16,7L20,4H28L32,7V13H16Z'),
  cut('M18,9H30', 2.2),
  line('M17,11Q5,14 11,2M31,11Q41,12 36,4', 1.8),
];
const hood = [
  fill('M13,17L18,6L24,2L30,6L35,17ZM17,18L8,42L19,37L26,42L33,39L41,44L31,18Z'),
  cut('M19,9L24,12L29,9', 2),
];
const mask = [fill('M21,6L15,2L24,3L30,1L27,6Z'), cut('M20,9H28M23,13H25', 1.8)];
const blade = [line('M12,29L5,13', 3), line('M5,24L13,21', 2)];
const brawn = [
  fill('M9,16L16,11L24,16L32,11L38,16L33,22L30,21L28,31H17L15,21L11,23Z'),
  cut('M13,16L21,21M35,16L27,21M19,27H29', 2),
];

function fighter(head: Part[], kit: Part[], armor: Part[] = []): Part[] {
  return [
    fill('M17,14H31L29,30H19Z'),
    fill('M19,28H29L34,42L38,46H28L24,34L20,46H10L14,42Z'),
    line('M18,16L12,22L14,28M30,16L34,23', 4),
    fill(ring(24, 9, 5)),
    ...armor,
    ...head,
    ...kit,
  ];
}

const hound = [
  fill(
    'M1,25L8,21L7,13L14,18L20,16L35,20L46,14L41,23L40,31L45,43H40L33,34L27,32L19,33L13,43H8L13,32L10,28L3,29Z',
  ),
  fill('M19,30L22,43H18L16,32ZM32,31L30,42H26L28,29Z'),
  cut('M7,23H9M12,21L16,27', 2),
];
const troll = [
  fill(
    'M8,14Q24,0 40,14L46,34L41,39L35,35L32,24L30,32L36,46H27L24,37L20,46H11L17,32L15,24L12,35L6,39L2,34Z',
  ),
  fill('M16,14L13,7L19,10L20,5H28L29,10L35,7L32,14L28,20H20Z'),
  cut('M19,12L22,13M26,13L29,12M20,17L24,19L28,17M11,19L16,23M37,19L32,23', 2),
];
const drake = [
  fill(
    'M2,22L10,16L12,10L15,16L21,13L24,18L29,15L32,20Q41,21 46,12Q46,28 37,29L42,43H36L31,34H20L15,43H9L14,31L11,27L2,28Z',
  ),
  fill('M20,30L24,43H20L16,35ZM31,32L29,43H25L26,33Z'),
  cut('M8,21H10M3,25H12M19,22L23,25L27,22', 2),
];
const orb = (x: number, y: number) => [fill(ring(x, y, 4)), cut(ring(x, y, 2), 1.6)];

export const CRAWL_ART = {
  gunslinger: () => fighter(mask, pistol),
  gunman: () => fighter(mask, rifle),
  brawler: () =>
    fighter(
      [],
      [
        line('M12,25L6,18M34,23L42,18', 5),
        fill(ring(6, 16, 5) + ring(42, 16, 5)),
        cut('M3,16H9M39,16H45', 2),
      ],
      brawn,
    ),
  duelist: () =>
    fighter(mask, [line('M34,25L43,4', 3), line('M31,17L42,21', 2), fill('M13,17L2,35L19,29Z')]),
  bruiser: () => fighter(mask, pistol, brawn),
  security: () => fighter(visor, pistol, plates),
  commando: () => fighter(visor, rifle, plates),
  'deck-runner': () => fighter(hood, pistol, [fill('M8,19H19V30H8Z')]),
  'orc-shotgun': () =>
    fighter(tusks, [
      fill('M5,22H13L17,20H46V25H31V28H19L15,25L5,29Z'),
      cut('M16,21H44M16,26H29', 1.8),
    ]),
  'orc-gunner': () => fighter(tusks, rifle, plates),
  'orc-skirmisher': () =>
    fighter(tusks, pistol, [line('M10,4L14,45', 2.5), fill('M10,1L6,11H14Z')]),
  'vr-pistol': () => fighter(headset, pistol),
  'vr-rifle': () => fighter(headset, rifle),
  'vr-heavy': () =>
    fighter(headset, [...rifle, fill('M27,25H35V32H27Z'), cut('M29,27H33', 2)], brawn),
  'vr-armor': () => fighter(headset, rifle, plates),
  'street-mage': () => fighter(hood, [...pistol, ...orb(7, 19)]),
  hound: () => hound,
  bioweapon: () => [
    ...hound,
    fill('M10,17L15,5L18,12L24,2L25,13L33,6L32,15L42,9L35,25L24,28Z'),
    cut('M17,17L23,23M24,16L28,22M29,16L33,19', 2),
  ],
  'cyber-hound': () => [
    ...hound,
    fill('M15,13L27,14L32,19L24,25L15,22Z'),
    cut('M17,16L23,21L27,17M4,24H11', 2),
  ],
  troll: () => troll,
  'troll-brute': () => [
    ...troll,
    fill('M4,21L3,9L14,5L18,12L12,21ZM30,12L34,5L45,9L44,21L36,21Z'),
    cut('M6,12L12,10M36,10L42,12M5,28L12,31M36,31L43,28', 2.4),
  ],
  drake: () => drake,
  dragon: () => [
    fill('M16,24L21,4L35,1L30,7L45,10L39,13L43,23L30,19L25,26Z'),
    cut('M22,20L25,8L36,13M25,9L28,18', 2),
    fill(
      'M1,14L9,9L10,2L14,8L19,6L15,14L21,25L33,25Q42,29 47,20Q46,36 36,34L38,44H32L28,35H20L17,44H11L14,32L10,18L2,19Z',
    ),
    cut('M7,13H9M3,16H11M13,19L17,26', 2),
  ],
  'gang-lieutenant': () => fighter(mask, pistol, [...plates, fill('M14,16L2,9L9,21L1,22L13,25Z')]),
  'gang-chief': () => fighter(visor, [...pistol, ...blade], brawn),
  captain: () => fighter([fill('M14,8L18,2H31L29,8Z'), cut('M18,8H29', 2)], rifle, plates),
  assassin: () => fighter(hood, [...blade, ...pistol]),
  'ai-core': () => [
    fill('M7,46V40H12V32H36V40H41V46ZM3,9H10V38H3ZM38,9H45V38H38Z'),
    fill(ring(24, 21, 16)),
    cut(ring(24, 21, 11), 2.5),
    cut(ring(24, 21, 5), 3),
    cut('M6,14V26M42,14V26M17,41H31', 2),
  ],
  'spirit-caller': () =>
    fighter(hood, [...orb(6, 12), ...orb(42, 12), line('M13,24L6,17M35,24L42,17', 3)]),
  'orc-chief': () => fighter(tusks, rifle, [...brawn, fill('M9,18L5,5L17,13ZM31,13L43,5L39,18Z')]),
  overseer: () => fighter(headset, [...rifle, ...blade], brawn),
  'ground-drone': () => [fill('M1,29L9,19H36L47,29L41,40H7Z'), cut('M9,34H39M17,24H30', 3)],
  'air-drone': () => [
    line('M2,12H16M32,12H46M9,12V23H39V12', 3),
    fill('M12,23L19,17H29L36,23L30,33H18Z'),
    cut('M20,24H28', 3),
  ],
};
