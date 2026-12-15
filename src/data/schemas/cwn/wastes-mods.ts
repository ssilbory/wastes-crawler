// Mod work in a Chrome Wastes game (docs/rules-adaptation.md, Chrome Wastes: Gear mods): weapon and
// armor mods being built at camp, and the free mods of Ace Driver 2 and Cyberdoc 2
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 1.6.1, 2.8.2).
import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** A weapon or armor mod being built at camp, paid for when it was started. */
export const ModProjectSchema = z.strictObject({
  /** The serial of the weapon or armor it goes on, carried by one of the crew. */
  serial: z.string().min(1),
  mod: IdSchema,
  /** Nights of one tech's work left, each a quarter of a build day. */
  left: z.int().min(1),
  /** Special components paid for it. */
  paid: z.int().min(0),
});
export type ModProject = z.infer<typeof ModProjectSchema>;

/** Ace Driver 2's free mod on the rig: it works while its driver is in the crew. */
export const AceModSchema = z.strictObject({ mod: IdSchema, driver: IdSchema });
export type AceMod = z.infer<typeof AceModSchema>;

/** Mod work as the world keeps it. */
export const modWorkFields = {
  modProjects: z.array(ModProjectSchema).default([]),
  /** Which project each operator on the mod job works on, by its serial. */
  modWork: z.record(IdSchema, z.string().min(1)).default({}),
  /** Patients who have had their free mod from a Cyberdoc 2. */
  cyberdocMods: z.array(IdSchema).default([]),
};
