// What a Chrome Wastes crew holds in common: the rig's stash, and what a party on foot finds.
import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** A vehicle's fitting or mounted gun off any vehicle, by its id in the SRD's or the house list. */
export const PartSchema = z.strictObject({ kind: z.enum(['fitting', 'weapon']), id: IdSchema });
export type Part = z.infer<typeof PartSchema>;

/** Everything in common but bullets, which a party on foot counts apart. */
const finds = {
  scrap: z.int().min(0),
  /** Special components for mods (2.8.2). */
  components: z.int().min(0).default(0),
  /** Dollars' worth of cyber maintenance supplies (3.6.1.2, 3.6.4). */
  supplies: z.int().min(0).default(0),
  /** Remote link kits (Sam's call): a jack point a hacker can walk away from. */
  remoteLinks: z.int().min(0).default(0),
  /** Paydata copied out of networks (4.2.6 Copy File); its holder is unset once they are lost. */
  paydata: z
    .array(z.strictObject({ site: IdSchema, value: z.int().min(0), holder: IdSchema.optional() }))
    .default([]),
  /** What's carried for jobs, by the job it is for: cargo loaded on taking it, or an item found. */
  cargo: z.array(z.strictObject({ job: IdSchema, item: z.string().min(1) })).default([]),
  /** Cyber out of a body, kept to sell or reinstall: used, so no new-cyber bonus (3.6.1). */
  implants: z.array(z.strictObject({ id: IdSchema })).default([]),
  /**
   * Magic items found or bought (Sam's calls, Chrome Wastes magic items): known once identified
   * (6.4.1), linked to one operator at most (6.4.2), and a wand's charges left.
   */
  magic: z
    .array(
      z.strictObject({
        uid: IdSchema,
        item: IdSchema,
        identified: z.boolean(),
        linked: IdSchema.nullable(),
        charges: z.int().min(0).nullable(),
      }),
    )
    .default([]),
  /** Grimoires, each one spell, and the shifts each mage has studied it (Sam's call). */
  grimoires: z
    .array(
      z.strictObject({
        uid: IdSchema,
        spell: IdSchema,
        studied: z.record(IdSchema, z.int().min(1)),
      }),
    )
    .default([]),
  /** Fittings and guns taken off vehicles at a garage, kept to fit again or sell (Refits). */
  parts: z.array(PartSchema).default([]),
};

export const FindsSchema = z.strictObject(finds);
export type Finds = z.infer<typeof FindsSchema>;

export const StashSchema = z.strictObject({
  bullets: z.int().min(0),
  ...finds,
});
