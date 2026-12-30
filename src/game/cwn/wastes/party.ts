// Who is where while the crew is split (docs/rules-adaptation.md, Chrome Wastes: Leaving the rig):
// the party on foot, those with the parked rig, and what the group being played holds. Together,
// everyone is in both groups and the rig's stash is the one purse.
import type {
  FleetVehicle,
  Finds,
  Guard,
  Operator,
  Passenger,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';

type Split = Pick<WastesWorld, 'away' | 'crew'>;
type Played = Split & Pick<WastesWorld, 'encounter' | 'stash'>;

const stayed = (w: Split, id: string): boolean => w.away?.stayed.includes(id) === true;

/** The operators the player travels with: all but those who stayed with a parked rig. */
export const party = (w: Split): Operator[] => w.crew.filter((o) => !stayed(w, o.id));

/** The operators with the rig: everyone, until some leave it. */
export const rigCrew = (w: Split): Operator[] =>
  w.away ? w.crew.filter((o) => stayed(w, o.id)) : w.crew;

/** Whether an operator is with the rig, the whole crew's home until some leave it. */
export const withRig = (w: Split, id: string): boolean => !w.away || stayed(w, id);

/** Whether the group being played is away from the rig: not when foes are at the rig itself. */
export const onFoot = (w: Pick<WastesWorld, 'away' | 'encounter'>): boolean =>
  Boolean(w.away) && w.encounter?.group !== 'rig';

/**
 * The world as the group that travels sees it: foes at the parked rig bring its crew into play,
 * but it's the party that moves on.
 */
export const travelling = (w: WastesWorld): WastesWorld => (w.away ? { ...w, encounter: null } : w);

type Fleeted = Pick<WastesWorld, 'away' | 'fleet'>;

/** The kept vehicle the party left the rig in, or null for a party on foot (Kept vehicles). */
export const partyVehicle = (w: Fleeted): FleetVehicle | null =>
  w.fleet.find((v) => v.uid === w.away?.vehicle) ?? null;

/** Whether the group being played is a party out in a kept vehicle. */
export const partyRides = (w: Fleeted & Pick<WastesWorld, 'encounter'>): boolean =>
  onFoot(w) && partyVehicle(w) !== null;

/** Whether the group being played is a party on foot, with no vehicle. */
export const walking = (w: Fleeted & Pick<WastesWorld, 'encounter'>): boolean =>
  onFoot(w) && !partyRides(w);

/** The group being played: the party, or those at the rig while its fight is on. */
export const present = (w: Split & Pick<WastesWorld, 'encounter'>): Operator[] =>
  onFoot(w) ? party(w) : rigCrew(w);

type Crewed = Split & Pick<WastesWorld, 'passengers'>;

/** Whether a passenger is with the rig: everyone until the crew splits, then all but some guards. */
export const ridesWithRig = (w: Pick<WastesWorld, 'away'>, p: Passenger): boolean =>
  !w.away || p.kind !== 'guard' || p.post === 'rig';

/** Every hired guard. */
export const guardsOf = (w: Pick<WastesWorld, 'passengers'>): Guard[] =>
  w.passengers.filter((p) => p.kind === 'guard');

/** The guards on foot with the party, or all of them while the crew is together. */
export const partyGuards = (w: Crewed): Guard[] =>
  guardsOf(w).filter((g) => !w.away || !ridesWithRig(w, g));

/** The guards with the rig. */
export const rigGuards = (w: Crewed): Guard[] => guardsOf(w).filter((g) => ridesWithRig(w, g));

/** The guards with the group being played. */
export const presentGuards = (w: Crewed & Pick<WastesWorld, 'encounter'>): Guard[] =>
  onFoot(w) ? partyGuards(w) : rigGuards(w);

/** Whether anyone who can fight is with the rig, an operator or a guard. */
export const rigManned = (w: Crewed): boolean => rigCrew(w).length + rigGuards(w).length > 0;

/** An operator in the group being played. */
export const member = (
  w: Split & Pick<WastesWorld, 'encounter'>,
  id: string,
): Operator | undefined => present(w).find((o) => o.id === id);

/** Why an operator or a guard with the other group can't act with this one, or null. */
export function elsewhere(w: Crewed & Pick<WastesWorld, 'encounter'>, id: string): string | null {
  const other = [...w.crew, ...guardsOf(w)].find((x) => x.id === id);
  if (!other || [...present(w), ...presentGuards(w)].includes(other)) return null;
  return `${other.name} is ${onFoot(w) ? 'with the rig' : 'away on foot'}`;
}

/** Everything but bullets the group being played holds: the rig's stash, or the party's finds. */
export const pack = (w: Played): Finds =>
  onFoot(w) ? (w.away as NonNullable<WastesWorld['away']>).finds : w.stash;

/** Where the bullets of the group being played are counted. */
export const ammo = (w: Played): { bullets: number } =>
  onFoot(w) ? (w.away as NonNullable<WastesWorld['away']>) : w.stash;

/** Both groups' goods, or the one stash while the crew is together. */
export const packs = (w: Pick<WastesWorld, 'away' | 'stash'>): Finds[] =>
  w.away ? [w.stash, w.away.finds] : [w.stash];

/** Adds bullets or scrap to what the group being played holds. */
export function gain(w: Played, what: 'bullets' | 'scrap', n: number): void {
  if (what === 'bullets') ammo(w).bullets += n;
  else pack(w).scrap += n;
}

/** Where the rig stands. */
export const rigHex = (w: Pick<WastesWorld, 'away' | 'position'>): WastesWorld['position'] =>
  w.away?.rigAt ?? w.position;

/** Why something that takes the rig can't be done with the crew split, or null. */
export function needsRig(w: Pick<WastesWorld, 'away' | 'position'>): string | null {
  if (!w.away) return null;
  return hexKey(w.away.rigAt) === hexKey(w.position)
    ? 'the rig is parked here: get back in first'
    : `the rig is parked at ${hexKey(w.away.rigAt)}: go back to it first`;
}
