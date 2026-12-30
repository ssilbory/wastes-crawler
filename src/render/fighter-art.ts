// Combat portraits share a 48-unit drawing. A two-unit edge survives the 32-pixel raster.
import type { Held, MonsterFigure } from '../data/schemas/index.ts';
import { HEADS, personParts, ring, shift, type Part, type PersonView } from './figure-art.ts';
import type { FigureView } from './figure-view.ts';
import { monsterParts } from './monster-art.ts';

const fill = (d: string): Part => ({ kind: 'fill', d });
const line = (d: string, width = 2): Part => ({ kind: 'line', d, width });
const cut = (d: string, width = 1.6): Part => ({ kind: 'cut', d, width });

// The head of each weapon clears the right shoulder. A drawn bow has a taut string.
const WEAPONS: Partial<Record<Held, Part[]>> = {
  bow: [
    line('M35,6Q47,13 44,25Q44,36 35,43', 2.8),
    line('M35,6L30,25L35,43', 1.4),
    line('M26,25H45'),
    fill('M41,21L48,25L41,29Z'),
  ],
  axe: [
    line('M33,33L39,7', 2.5),
    fill('M35,7L41,8L46,5Q48,12 44,19L40,14L34,13Z'),
    cut('M44,9L43,14'),
  ],
  spear: [line('M34,44L38,8', 2.4), fill('M39,0L42,9L37,12L34,9Z')],
  blade: [line('M33,31L39,11', 2.6), fill('M34,23L38,8L43,3L42,10L37,24Z'), line('M31,21L40,24')],
  staff: [line('M35,46L37,11', 2.6), fill(ring(37, 7, 5)), cut(ring(37, 7, 2.5))],
};

function foot(v: PersonView): Part[] {
  const weapon = WEAPONS[v.held];
  const stance = 'M18,29H30L33,42L36,46H28L24,34L20,46H12L16,42Z';
  const parts = personParts({ ...v, shield: false, held: weapon ? 'fist' : v.held }, stance);
  if (v.garb === 'armor')
    parts.push(
      fill('M12,20L14,14L20,12L25,15L30,12L35,14L36,20L29,19L24,23L19,19Z'),
      cut('M19,16L24,20L29,16'),
      cut('M20,8H28', 2),
    );
  if (v.garb === 'cloak') parts.push(fill('M17,15Q12,24 5,35L16,33L20,23Z'));
  if (v.shield)
    parts.push(fill(ring(12, 26, 8)), cut(ring(12, 26, 5.6)), cut('M12,24V28M10,26H14'));
  return [...parts, ...(weapon ?? [])];
}

// Give similar profiles a distinct edge at play size.
const DETAILS: Partial<Record<MonsterFigure, Part[]>> = {
  boar: [
    fill('M3,32Q0,29 1,22L7,30ZM12,22L9,15L18,19Z'),
    fill('M21,33L14,42H18L26,35ZM37,34L33,42H36L41,35Z'),
    cut('M14,24L11,28M18,22L15,26'),
  ],
  beast: [
    fill('M9,22L1,23L4,29L14,27L17,31L23,31L17,20L15,13L11,20Z'),
    fill('M20,30L14,42H17L26,31ZM38,30L32,42H35L42,30Z'),
    cut('M7,22H10M3,26H10'),
  ],
  'big-cat': [fill('M4,27L6,37L9,29Z'), cut('M20,23L22,28M26,23L28,29M32,23L34,28')],
  'great-beast': [fill('M10,25Q14,8 26,17L31,25Z'), cut('M11,25H14M6,30H12')],
  giant: [fill('M31,3L47,5L46,14L30,12Z'), cut('M34,7L43,8')],
  brute: [fill('M38,8L46,4L47,18L40,14Z'), cut('M18,17L29,28')],
  soldier: [fill('M20,6Q12,5 12,13Q7,1 23,2L25,6Z'), cut('M20,8H28', 2)],
};

function creature(shape: MonsterFigure): Part[] {
  return [...monsterParts(shape), ...(DETAILS[shape] ?? [])];
}

/** Weapons held up from the saddle, or over a centaur's back. */
const RIDER_KIT: Record<Held, Part[]> = {
  fist: [],
  blade: [line('M34,21L44,3', 3), line('M34,12L41,16')],
  great: [line('M33,22L45,2', 4), line('M33,10L42,15')],
  dagger: [line('M34,20L40,10', 2.4), line('M33,14L39,17')],
  axe: [line('M35,22L39,5'), fill('M36,5L45,3L44,13L35,10Z')],
  mace: [line('M35,20L40,6'), fill(ring(40, 6, 4))],
  maul: [line('M35,22L39,5'), fill('M34,2L46,5L44,11L32,8Z')],
  spear: [line('M35,22L39,5', 2.4), fill('M40,0L43,9L35,7Z')],
  polearm: [line('M36,23L38,1'), fill('M37,5L44,6L45,14L37,11Z')],
  staff: [line('M35,23L38,6'), fill(ring(38, 5, 4)), cut(ring(38, 5, 2))],
  bow: [line('M36,3Q48,14 34,25'), line('M36,3L34,25', 1.4)],
  gun: [line('M33,18L46,12', 4)],
};

/** A centaur's weapon stands clear of its back, where one at its side would be lost. */
function centaur(v: PersonView): Part[] {
  if (v.held === 'fist') return personParts(v);
  const kit = RIDER_KIT[v.held].map((part) => shift(part, -6, -1));
  return [...personParts({ ...v, held: 'fist' }), line('M23,15.5L28.4,20', 2.8), ...kit];
}

// Keep the mount's actual profile. The saddle and boot bridge backs of different heights.
function seated(v: PersonView, shape: MonsterFigure): Part[] {
  const parts = creature(shape);
  parts.push(
    fill('M17,20L27,15L34,21L34,29H18Z'),
    cut('M16,21L21,26L34,25L36,20', 2),
    fill('M19,13Q24,9 29,12L32,21H18Z'),
    fill(ring(24, 7, 5)),
    cut('M20,7H26', 2),
    line('M20,14L14,20M29,14L36,17', 3),
    cut('M28,22L24,24L23,32H19', 2.4),
    cut('M12,26L18,21'),
  );
  parts.push(...HEADS[v.head].map((part) => shift(part, 0, -1)));
  if (v.shield) parts.push(fill(ring(15, 17, 6)), cut(ring(15, 17, 4)));
  return [...parts, ...RIDER_KIT[v.held]];
}

export function fighterParts(v: FigureView): Part[] {
  if (v.kind === 'monster') return creature(v.shape);
  if (v.mount) return seated(v, v.mount);
  return v.body === 'centaur' ? centaur(v) : foot(v);
}
