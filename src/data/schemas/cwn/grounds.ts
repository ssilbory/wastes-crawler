import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** Where a fight on foot can be: what is drawn behind it, and which grounds it can have. */
export const GroundPlaceSchema = z.enum(['street', 'wastes', 'tunnel']);

/** What cover is drawn as (src/render/foot/cover-art.ts). */
export const CoverArtSchema = z.enum([
  'car',
  'wall',
  'crates',
  'barrier',
  'rocks',
  'tires',
  'scrap',
  'pillar',
  'generator',
  'drums',
  'pipes',
]);

/** A piece of cover to stand behind (vendor/cwn-srd/ 2.4.5.2): light is -2, heavy -4. */
export const CoverPieceSchema = z.strictObject({
  /** As it reads after "the": "concrete wall". */
  name: z.string().min(1),
  cover: z.enum(['light', 'heavy']),
  /** How many fit behind it. */
  room: z.union([z.literal(1), z.literal(2)]),
});

const SpotsSchema = z
  .array(z.strictObject({ band: z.enum(['far', 'close']), piece: CoverArtSchema }))
  .min(1);

/** The ground of a Chrome fight on foot, by place (data/content/chrome/fight-grounds.json). */
export const FightGroundsSchema = z.strictObject({
  /** Foes with no cover on their side: anyone fighting beside one, or for one of these rungs. */
  openFoes: z.strictObject({
    npcs: z.array(IdSchema),
    creatures: z.array(IdSchema),
    rungs: z.array(IdSchema),
  }),
  /** What a fight in the open on each map is set in. */
  maps: z.record(IdSchema, GroundPlaceSchema),
  pieces: z.record(CoverArtSchema, CoverPieceSchema),
  /** Each side's cover, one of a place's grounds to a fight. */
  grounds: z
    .array(
      z.strictObject({
        id: IdSchema,
        place: GroundPlaceSchema,
        party: SpotsSchema,
        enemy: SpotsSchema,
      }),
    )
    .min(1),
});
export type FightGrounds = z.infer<typeof FightGroundsSchema>;
export type GroundPlace = z.infer<typeof GroundPlaceSchema>;
export type CoverArt = z.infer<typeof CoverArtSchema>;
export type CoverPiece = z.infer<typeof CoverPieceSchema>;
