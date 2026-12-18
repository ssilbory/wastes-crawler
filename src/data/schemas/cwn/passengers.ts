// NPCs travelling with the crew (docs/rules-adaptation.md, Chrome Wastes: Passengers, Hired guards),
// the guards settlements sell, and the captives a road encounter can hold.
import { z } from 'zod';
import { IdSchema } from '../common.ts';

const aboard = {
  id: IdSchema,
  name: z.string().min(1),
  /** Their stat line in data/cwn-srd/npcs.json. */
  npc: IdSchema,
  hp: z.int().min(1),
};

/** A hired guard, who fights: a seat in the rig, and a day's wage each morning. */
const GuardSchema = z.strictObject({
  ...aboard,
  kind: z.literal('guard'),
  /** What they were hired as (the content's guards). */
  type: IdSchema,
  /** Dollars a day, as agreed when they signed on. */
  wage: z.int().min(1),
  /** System Strain from healing (2.5.2), eased a point a rested night. */
  strain: z.int().min(0),
  /** Today's uses of what costs more Strain each time, such as Haste's extra action; none if absent. */
  dayUses: z.record(z.string(), z.int().min(1)).optional(),
  /** Who they are with while the crew is split. */
  post: z.enum(['party', 'rig']),
});
export type Guard = z.infer<typeof GuardSchema>;

/** Someone who takes a seat in the rig, in the save: only guards fight. */
export const PassengerSchema = z.discriminatedUnion('kind', [
  /** An escort belongs to the job that is its source. */
  z.strictObject({ ...aboard, kind: z.literal('escort'), source: IdSchema }),
  /** A captive's source is the captive they are. */
  z.strictObject({ ...aboard, kind: z.literal('captive'), source: IdSchema }),
  GuardSchema,
]);
export type Passenger = z.infer<typeof PassengerSchema>;
/** A passenger who doesn't fight. */
export type Rider = Exclude<Passenger, Guard>;

/** A kind of guard settlements sell (vendor/cwn-srd/ 3.2.2 wages, 5.4.0 stat lines). */
export const GuardTypeSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  npc: IdSchema,
  /** Dollars a day, the same on every map. */
  wage: z.int().min(1),
  /** The shallowest map (its depth) whose settlements have them. */
  minDepth: z.int().min(0),
});
export type GuardType = z.infer<typeof GuardTypeSchema>;

/** Someone foes on the road hold, freed by beating them. */
export const CaptiveSchema = z.strictObject({
  id: IdSchema,
  /** As a sentence has it: "a captured water hauler". */
  name: z.string().min(1),
  npc: IdSchema,
  /** Their home settlement, on the map they are held on. */
  destination: IdSchema,
  /** Into the rig's stash when they get home, with experience for each operator. */
  bullets: z.int().min(0),
  scrap: z.int().min(0),
  xp: z.int().min(0),
  /** What the crew sees of them among the foes. */
  text: z.string().min(1),
});
export type Captive = z.infer<typeof CaptiveSchema>;
