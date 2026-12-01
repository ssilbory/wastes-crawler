// Side-on silhouettes for the chase strip (phase 9d), facing right, wheels on y = 0, about 80
// units long at most and centered on x = 0.

export type ChaseArt = 'bike' | 'car' | 'truck' | 'tank' | 'hover' | 'flyer';

/** The body, then the wheels (or skirt, or rotor), as SVG path data, and the top of it all. */
export const CHASE_ART: Record<ChaseArt, { body: string; wheels: string; top: number }> = {
  bike: {
    top: -20,
    body: 'M-16,-8 L-4,-12 L2,-20 L8,-20 L6,-12 L16,-10 L18,-6 L-16,-6 Z',
    wheels: 'M-18,-4 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0 M8,-4 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0',
  },
  car: {
    top: -30,
    body: 'M-32,-8 L-30,-18 L-14,-20 L-6,-30 L14,-30 L22,-20 L32,-17 L34,-8 Z',
    wheels: 'M-26,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M14,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0',
  },
  truck: {
    top: -38,
    body: 'M-40,-8 L-40,-38 L12,-38 L12,-28 L28,-28 L38,-18 L40,-8 Z',
    wheels:
      'M-36,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M-20,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0 M22,-6 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0',
  },
  tank: {
    top: -40,
    body: 'M-38,-10 L-34,-28 L-10,-32 L-6,-40 L16,-40 L20,-32 L36,-28 L40,-10 Z M16,-36 L42,-36 L42,-33 L16,-33 Z',
    wheels: 'M-38,-10 L40,-10 L34,0 L-32,0 Z',
  },
  hover: {
    top: -38,
    body: 'M-38,-12 L-32,-26 L-8,-30 L4,-38 L20,-38 L30,-28 L40,-22 L40,-12 Z',
    wheels: 'M-40,-12 L42,-12 L36,-4 L-34,-4 Z',
  },
  flyer: {
    top: -44,
    body: 'M-36,-30 L-20,-28 L-8,-36 L14,-36 L26,-28 L20,-22 L-22,-24 Z M-40,-38 L-34,-38 L-30,-30 L-36,-30 Z',
    wheels: 'M-30,-44 L30,-44 L30,-42 L-30,-42 Z M-1,-44 L1,-44 L1,-36 L-1,-36 Z',
  },
};

const BY_ID: Record<string, ChaseArt> = {
  motorcycle: 'bike',
  tank: 'tank',
  apc: 'tank',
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
