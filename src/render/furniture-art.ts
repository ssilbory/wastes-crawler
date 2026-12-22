// Drawing data for dungeon furniture (docs/presentation-plan.md, V4): rubble, bones, an altar, a
// fountain, a brazier, each standing in a 48 by 48 box on y = 46 like the fight figures
// (figure-art.ts), and where each stands in the first-person view.
import type { Furniture } from '../data/schemas/index.ts';
import { ring, type Part } from './figure-art.ts';
import { standIn } from './dungeon-geometry.ts';
import { lightFrom, type Relief } from './figure-draw.ts';

const fill = (d: string, tone?: Part['tone']): Part => ({
  kind: 'fill',
  d,
  ...(tone ? { tone } : {}),
});
const line = (d: string, width = 2, tone?: Part['tone']): Part => ({
  kind: 'line',
  d,
  width,
  ...(tone ? { tone } : {}),
});
const cut = (d: string, width = 1): Part => ({ kind: 'cut', d, width });

/** A broken rib cage and scattered long bones at the crypt's first turn. */
export const CRYPT_BONES: Part[] = [
  fill('M5,45L14,42L27,41L42,44L33,46H10Z', 'shadow'),
  line('M24,40L35,37M8,44L14,41M27,45L40,42', 1.2),
  fill(ring(27, 45, 1.1) + ring(40, 42, 1.1) + ring(8, 44, 1)),
  line(
    'M23,44Q21,39 25,39Q29,39 29,43M26,43Q25,38 28,38Q32,38 32,42M30,41Q29,37 31,37Q34,37 35,40',
    1,
  ),
  fill('M12,39Q12,34 17,34Q22,34 22,39L21,42L19,43V45H15L14,42L12,41Z'),
  fill(ring(15.2, 39.6, 1.3) + ring(19, 39.4, 1.3) + 'M16,42L17,40L18,42Z', 'shadow'),
  cut('M16,45V44M17.5,45V44M18.5,34.5L17,35.5L18,36L17.5,37', 0.55),
  line('M13.5,37Q15,34 17.5,35', 0.7, 'enamel'),
];

export type FurnitureKind =
  | Furniture['kind']
  | 'terminal'
  | 'sentry'
  | 'camera'
  | 'safe'
  | 'vehicle'
  | 'transit-display'
  | 'shop-display'
  | 'relay-display';

const ART: Record<FurnitureKind, Part[]> = {
  'transit-display': [
    // Station sign with a train pictogram, hung above the fare kiosk.
    fill('M9,7H35V12H9Z'),
    line('M11,7V5M33,7V5M10,7.5H34', 0.6, 'enamel'),
    fill('M11,8H14V11H11Z', 'ochre'),
    fill('M16,8H20L21,9V10.5H15V9Z', 'enamel'),
    cut('M16,9H20M16,11L17,10M19,10L20,11', 0.5),
    line('M23,9H32M23,10.5H28', 0.65, 'enamel'),
    // Kiosk footing and the sentry’s contact shadow.
    fill('M2,46L6,44H40L47,46L43,47H4Z', 'shadow'),
    fill('M5,46V29L8,26V15L10,13H22L24,15V26L27,30V46Z'),
    fill('M22,15L24,16V26L27,30V44H23V29L20,26V15Z', 'shadow'),
    fill('M7,30H23V44H7Z', 'enamel'),
    fill('M10,16H21V24H10Z', 'shadow'),
    fill('M11,17H20V22H11Z', 'water'),
    line('M12,20L15,20L18,18M7,31H22M8,42V44H20', 0.55, 'enamel'),
    cut('M9,27H21M10,32H20M9,39H16M9,40.5H14', 0.65),
    fill('M18,27.8H21V29H18ZM17,34H21V36.5H17Z', 'ochre'),
    cut('M18,35H20', 0.65),
    // Inactive sentry. The sensor and barrel have recessed openings.
    fill('M27,46L31,36H37L45,46H40L34,40L31,46Z'),
    fill('M27,29H36L39,31V36H27ZM38,31H46V34H38Z'),
    fill('M28,30H34V32.5H28ZM44,31H46V33.5H44Z', 'shadow'),
    line('M34,29.5H36L38,31M37,39L42,45', 0.6, 'enamel'),
    cut('M29,34H37M33,36V39', 0.8),
  ],
  'shop-display': [
    // A chain hoist suspends the stripped body. The wheel wells and open cab read in silhouette.
    fill('M3,45L12,42H37L46,45L40,47H8Z', 'shadow'),
    fill('M7,7H41V10H7Z', 'ochre'),
    line('M12,9V24M35,9V24', 1.6),
    line('M12,11V22M35,11V22', 0.75, 'enamel'),
    cut('M11.3,13H12.7M11.3,17H12.7M11.3,21H12.7M34.3,13H35.7M34.3,17H35.7M34.3,21H35.7', 0.75),
    fill('M5,28L11,24H15L20,18H30L36,25L42,26L45,30L43,36H37L35,32H30L27,36H18L16,32H11L9,36H5Z'),
    fill('M17,25L21,20H29L33,25Z', 'shadow'),
    fill('M6,29H19V30.5H6ZM31,29H43V30.5H31Z', 'ochre'),
    fill('M6.5,31.5H9.5L9,33H6ZM33,26H38L39,27.3H34Z', 'shadow'),
    cut('M20,28L19,32M26,28L24,33M41,31L39,34', 0.7),
    cut('M24,20V25M9,27H15M32,27H40M19,34H27', 0.8),
    line('M6,29H12M36,28H41', 0.7, 'enamel'),
    fill('M10,40H17L19,46H8ZM32,40H38L40,46H30Z', 'shadow'),
  ],
  'relay-display': [
    fill('M6,46L12,44H39L44,46L39,47H9Z', 'shadow'),
    fill('M9,13L13,9H38L42,13V46H9Z'),
    fill('M13,11H39V43H13Z', 'enamel'),
    fill('M16,14H36V41H16Z', 'shadow'),
    line('M17,17H35M17,23H35M17,29H35M17,35H35M17,39H35', 2),
    line('M17,19H29M17,25H29M17,31H29M17,37H29', 0.65, 'enamel'),
    fill('M31,17H35V19H31ZM32,23H35V25H32ZM30,29H35V31H30ZM33,35H35V37H33Z', 'signal'),
    line('M19,10V6H39V2M26,10V7.5H43V2', 1.1, 'ochre'),
    cut('M11,14V43M40,14V43M17,45H32', 0.75),
  ],
  terminal: [
    fill('M12,46V29L15,26V13H33V25L38,29V46Z'),
    cut('M14,35H36M17,40H33', 1),
    fill('M18,16H30V23H18Z', 'water'),
    line('M19,19H26M19,21H23', 0.8),
    cut('M16,30H33M20,28V32M25,28V32M30,28V32', 0.8),
  ],
  sentry: [
    fill('M17,46L21,35H27L33,46H28L24,39L21,46Z'),
    fill('M14,27H32L36,30V35H14Z'),
    fill('M10,28H18V33H10ZM32,30H42V33H32Z'),
    cut('M18,32H28M23,35V39', 1),
    fill('M28,28H32V31H28Z', 'flame'),
  ],
  camera: [
    fill('M22,46V23H26V46ZM18,46H30V44H18Z'),
    fill('M14,16H32V24H14L12,21Z'),
    cut('M18,18H28', 1),
    fill('M13,19H17V22H13Z', 'flame'),
  ],
  safe: [
    fill('M10,46V27L14,23H36L39,27V46Z'),
    cut('M13,28H36V43H13Z', 1),
    line('M30,32V38M27,35H33', 1.4),
  ],
  vehicle: [
    // A raider's car side on: body, cab, wheels in shadow, a lamp.
    fill('M4,45L6,44H42L45,45L42,47H6Z', 'shadow'),
    fill('M5,42V35L9,33L15,27H31L37,33L43,34V42Z'),
    cut('M16,29H23V33H14ZM25,29H30L35,33H25Z', 0.8),
    fill(`${ring(13, 42, 4)}${ring(35, 42, 4)}`, 'shadow'),
    cut(`${ring(13, 42, 1.5)}${ring(35, 42, 1.5)}`, 0.8),
    fill('M40,35H43V37H40Z', 'ochre'),
  ],
  rubble: [
    fill('M6,46L9,40L15,38L19,41L24,35L31,36L35,40L41,41L43,46Z'),
    fill('M16,46L18,43L23,42L25,46Z'),
    cut('M15,38L17,46M24,35L22,46M31,36L33,46M19,41L25,40', 0.8),
  ],
  bones: [
    fill(ring(19, 41.4, 3.4)),
    fill('M17.2,43.4H20.8V46H17.2Z'),
    cut(`${ring(17.8, 41, 0.8)}${ring(20.2, 41, 0.8)}`, 0.7),
    cut('M18.3,45.4V44.2M19,45.4V44.2M19.7,45.4V44.2', 0.4),
    line('M25,45.2L36,42.8M9,45.6L14.6,44.8M28,43.6L31.6,45.6', 1.3),
    fill(`${ring(24.8, 45.3, 1)}${ring(36.2, 42.6, 1)}${ring(8.6, 45.7, 0.8)}`),
  ],
  altar: [
    fill('M13,30.6H35V46H13Z'),
    fill('M10,27.4H38V31.4H10Z'),
    cut('M13,34H35M24,34V46', 0.8),
    fill('M15.4,21.6H17.6V27.4H15.4ZM30.4,21.6H32.6V27.4H30.4Z'),
    fill(
      'M16.5,17.4Q18.4,20 16.5,21.6Q14.6,20 16.5,17.4ZM31.5,17.4Q33.4,20 31.5,21.6Q29.6,20 31.5,17.4Z',
      'flame',
    ),
  ],
  fountain: [
    fill('M7,35.6Q24,30.4 41,35.6L38,46H10Z'),
    fill('M22,22.6H26V35H22Z'),
    fill('M15,22.4Q24,18.6 33,22.4L31,25.6H17Z'),
    line('M17.4,24.6Q13,28.4 13.4,34M30.6,24.6Q35,28.4 34.6,34M24,18.6V13.4', 1.1, 'water'),
    line('M11,36.6Q24,33.2 37,36.6', 1.2, 'water'),
  ],
  brazier: [
    line('M18,46L22,34.4M30,46L26,34.4M24,46V34.4', 1.8),
    fill('M13,29.4Q24,38.6 35,29.4Z'),
    fill(
      'M15.6,29.4Q16,22 20,24.4Q21,16.6 24.6,14Q24.6,20.4 28.4,21.4Q31,24.4 32.4,29.4Z',
      'flame',
    ),
    fill('M20.4,29.4Q21,25 23.6,24.6Q24,20.6 26.4,19.6Q26,24 28,26Q29,27.6 28.6,29.4Z', 'flame'),
  ],
};

export function furnitureParts(kind: Furniture['kind']): Part[] {
  return ART[kind];
}

/** A piece of furniture in view: its parts, and its 48-unit box in view pixels. */
export interface FurnitureArt {
  kind: FurnitureKind;
  parts: Part[];
  x: number;
  y: number;
  size: number;
  /** Which edge catches the party's light (figure-draw.ts). */
  light: Relief;
  /** The cell it stands in: how many ahead of the party, and how many across (right positive). */
  depth: number;
  lateral: number;
}

/** The furniture on the cell `depth` ahead and `lateral` across, standing in its middle. */
export function furnitureIn(kind: FurnitureKind, depth: number, lateral: number): FurnitureArt {
  const { x, y, size } = standIn(depth + 0.5, lateral);
  return { kind, parts: ART[kind], x, y, size, light: lightFrom(x + size / 2), depth, lateral };
}
