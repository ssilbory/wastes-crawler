// NPCs travelling in the rig with the crew (docs/rules-adaptation.md, Chrome Wastes: Passengers),
// and the captives a road encounter can hold.
import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** Someone who takes a seat in the rig and doesn't fight, in the save. */
export const PassengerSchema = z.strictObject({
  id: IdSchema,
  kind: z.enum(['escort', 'captive']),
  /** What they belong to: an escort's job, or the captive they are. */
  source: IdSchema,
  name: z.string().min(1),
  /** Their stat line in data/cwn-srd/npcs.json. */
  npc: IdSchema,
  hp: z.int().min(1),
});
export type Passenger = z.infer<typeof PassengerSchema>;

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
