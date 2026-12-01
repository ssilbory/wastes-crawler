// The Graced's numbers (vendor/cwn-srd/ 6.3.1 art points, 6.3.1.1 the arts, 6.3.2 cyberware).

/** 6.3.1.1: arts that raise a modifier can't take it past +3. */
export const ART_MODIFIER_CAP = 3;

/** 6.3.1: the art points gained by this level, from the table's rows. */
export function artPointsEarned(
  table: readonly { level: number; points: number }[],
  level: number,
): number {
  return table.filter((r) => r.level <= level).reduce((t, r) => t + r.points, 0);
}

/** 6.3.2: each cyber system costs its System Strain in art points, at least one. */
export function cyberArtPenalty(strains: readonly number[]): number {
  return strains.reduce((t, s) => t + Math.max(1, s), 0);
}

/** Blades of Will and Hand of Doom: a bonus of the level divided by three, rounded down. */
export const levelThird = (level: number): number => Math.floor(level / 3);

/** Skin of Steel: a base AC of 15 plus half the level rounded up, and +1 Trauma Target (+2 at 5th). */
export function skinOfSteel(level: number): { ac: number; traumaTarget: number } {
  return { ac: 15 + Math.ceil(level / 2), traumaTarget: level >= 5 ? 2 : 1 };
}

/** Martial Instinct: bonus rolls equal to the highest combat skill, at least one. */
export function instinctRolls(skills: Readonly<Record<string, number>>): number {
  return Math.max(1, ...['punch', 'shoot', 'stab'].map((s) => skills[s] ?? 0));
}

/** Hand of Doom's unarmed attack: 1d10, Shock 2/15, lethal with a 1d8 Trauma Die at x3. */
export const HAND_OF_DOOM = {
  damage: { count: 1, sides: 10, modifier: 0 },
  shock: { damage: 2, maxAc: 15 },
  trauma: { die: { count: 1, sides: 8, modifier: 0 }, rating: 3 },
} as const;

/** Refulgent Vitality: twice the level healed each night, not the level alone. */
export const VITALITY_HEALING = 2;
