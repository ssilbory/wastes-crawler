// Side-on silhouettes for the chase strip (phase 9d), facing right, wheels on y = 0, about 80
// units long at most and centered on x = 0.

export type ChaseArt = 'bike' | 'car' | 'truck' | 'tank' | 'carrier' | 'hover' | 'flyer';

/** Side-on profiles with separate chassis, running gear, and material details. */
export const CHASE_ART: Record<
  ChaseArt,
  { body: string; wheels: string; trim: string; glass: string; top: number }
> = {
  bike: {
    top: -23,
    body: 'M-11,-8L-7,-15H0L4,-23H10L13,-18L9,-14H3L1,-10Z',
    wheels: 'M-20,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0 M9,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0',
    trim: 'M-16,-8H-7L2,-12L14,-11L17,-9H4L-2,-6H-15Z',
    glass: 'M5,-21H10L12,-18H8Z',
  },
  car: {
    top: -31,
    body: 'M-36,-8L-33,-17L-16,-20L-8,-31H14L24,-20L33,-18L37,-13V-8Z',
    wheels: 'M-26,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M14,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0',
    trim: 'M-35,-12H36V-9H-36Z M-31,-17H-24V-15H-32Z M26,-18H33L35,-15H27Z',
    glass: 'M-14,-21L-7,-29H4V-21Z M7,-29H13L21,-21H7Z',
  },
  truck: {
    top: -39,
    body: 'M-40,-8V-39H6V-28H25L37,-19L41,-13V-8Z',
    wheels:
      'M-36,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M-20,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M22,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0',
    trim: 'M-38,-34H3V-31H-38Z M-36,-26H3V-24H-36Z M-37,-11H40V-8H-39Z',
    glass: 'M10,-26H24L32,-19H10Z',
  },
  tank: {
    top: -37,
    body: 'M-41,-10L-35,-25H-12L-8,-37H11L23,-31V-25H35L42,-10Z M20,-32H44V-29H20Z',
    wheels: 'M-38,-10 L40,-10 L34,0 L-32,0 Z',
    trim: 'M-34,-25H36V-22H-35Z M-27,-4H34V-2H-30Z',
    glass: 'M-5,-33H9L13,-30H-5Z',
  },
  carrier: {
    top: -30,
    body: 'M-41,-10L-35,-30H16L37,-24L42,-12L36,-8H-34Z',
    wheels:
      'M-33,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0 M-13,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0 M7,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0 M25,-5a6,6 0 1,0 12,0a6,6 0 1,0 -12,0',
    trim: 'M-34,-24H19L29,-20H-35Z M-39,-12H39L36,-9H-36Z',
    glass: 'M-19,-29H-4V-26H-20Z M21,-27L34,-23L35,-20H27Z',
  },
  hover: {
    top: -38,
    body: 'M-41,-14L-34,-24L-9,-28L4,-38H18L29,-27L40,-22L42,-14Z',
    wheels: 'M-40,-12 L42,-12 L36,-4 L-34,-4 Z',
    trim: 'M-36,-16H40V-13H-38Z M-27,-22H-15L-18,-19H-31Z',
    glass: 'M1,-28L7,-35H17L24,-28Z',
  },
  flyer: {
    top: -44,
    body: 'M-42,-32H-34L-28,-29L-9,-28L-3,-37H15L27,-30L24,-21H-6L-15,-24L-36,-26Z',
    wheels: 'M-30,-44 L30,-44 L30,-42 L-30,-42 Z M-1,-44 L1,-44 L1,-36 L-1,-36 Z',
    trim: 'M-7,-24H21L17,-22H-6Z M-10,-20H18V-18H-11Z',
    glass: 'M6,-34H15L23,-29H6Z',
  },
};

const BY_ID: Record<string, ChaseArt> = {
  motorcycle: 'bike',
  tank: 'tank',
  apc: 'carrier',
  gev: 'hover',
  casra: 'hover',
  helicopter: 'flyer',
  'micro-flyer': 'flyer',
  dropcraft: 'flyer',
};
const BY_SIZE: Record<string, ChaseArt> = { small: 'bike', medium: 'car', large: 'truck' };

/** The silhouette for an SRD vehicle: by its kind where one fits, else by its size. */
export function chaseArt(v: { id: string; size: string }): ChaseArt {
  return BY_ID[v.id] ?? BY_SIZE[v.size] ?? 'car';
}
