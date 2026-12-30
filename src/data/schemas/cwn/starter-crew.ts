import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { OperatorItemBaseSchema, OperatorItemSchema, SpiritDesignSchema } from './operator.ts';

export const StarterCrewSchema = z
  .array(
    z
      .strictObject({
        id: IdSchema,
        name: z.string().min(1).max(60),
        /** What the starter does for the crew, named in the new-game hint. */
        role: z.string().min(1).max(40),
        goal: z.string().min(1).max(200),
        scores: z.strictObject({
          str: z.int(),
          dex: z.int(),
          con: z.int(),
          int: z.int(),
          wis: z.int(),
          cha: z.int(),
        }),
        background: IdSchema,
        learning: z.tuple([z.int().min(0), z.int().min(0)]),
        edges: z.tuple([IdSchema, IdSchema]),
        focus: IdSchema,
        skillPicks: z.record(z.string(), IdSchema),
        freeSkill: IdSchema,
        cyber: z.array(IdSchema),
        programs: z.array(IdSchema),
        bought: z.array(OperatorItemSchema),
        freeItem: OperatorItemBaseSchema.omit({ quantity: true }).optional(),
        /** A weapon in place of the free item, whatever it costs (docs/rules-adaptation.md, The rig). */
        issued: IdSchema.optional(),
        /** Which games the starter joins: only with magic off, only with it on, or both if absent. */
        setting: z.enum(['plain', 'magic']).optional(),
        /** Made with magic (a Spellcaster or Summoner), so the starter needs magic on. */
        magic: z.literal(true).optional(),
        spells: z.array(IdSchema).optional(),
        spirit: SpiritDesignSchema.optional(),
      })
      .refine((s) => !s.magic || s.setting === 'magic', {
        message: 'a starter made with magic joins only games with magic on',
      })
      .refine((s) => (s.freeItem === undefined) !== (s.issued === undefined), {
        message: 'a starter has a free item or an issued weapon, and not both',
      }),
  )
  .min(1);

export type StarterCrew = z.infer<typeof StarterCrewSchema>;
