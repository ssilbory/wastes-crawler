// Hacking on the Cities Without Number SRD (vendor/cwn-srd/): 3.7.0 Cyberdecks, 4.1.2 Connecting
// to Cyberspace, 4.1.3 Access, and 4.3.2 Writing Programs.

/** 4.1.3: base Access is the Int modifier, plus Program skill, plus the deck's Bonus Access. */
export function baseAccess(intMod: number, program: number | null, deckAccess: number): number {
  return Math.max(0, intMod + (program ?? 0) + deckAccess);
}

/** 4.1.2: cyberspace checks take -2 over a wireless link and -1 through a VR crown. */
export const WIRELESS_PENALTY = -2;
export const VR_CROWN_PENALTY = -1;

export type Link = 'cranial-jack' | 'vr-crown';
/** 4.1.2: what a link costs on cyberspace checks; wireless stacks on top. */
export function linkPenalty(link: Link, wireless: boolean): number {
  return (link === 'vr-crown' ? VR_CROWN_PENALTY : 0) + (wireless ? WIRELESS_PENALTY : 0);
}

/** 4.3.2: writing a Verb or Subject takes Program-1 and a week, less a day per Program level. */
export const WRITE_MIN_PROGRAM = 1;
export function writeDays(program: number): number {
  return 7 - program;
}

/**
 * 4.3.2: two written programs kept up per Program level; Expert Programmer (1.6.1) keeps up its
 * level plus two more.
 */
export function writeCapacity(program: number | null, expertLevel: number | null): number {
  return 2 * Math.max(0, program ?? 0) + (expertLevel === null ? 0 : expertLevel + 2);
}

/** 1.5.2 Hacker: a Cranial Jack (3.6.7), a scrap deck (3.7.0), and eight Verbs or Subjects. */
export const CRANIAL_JACK = 'cranial-jack';
export const SCRAP_DECK = 'scrap-deck';
export const HACKER_PICKS = 8;
