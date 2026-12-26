import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** A colour ramp of the pixel art (src/render/pixel/palette.ts), and how bright, 0 to 1. */
const InkSchema = z.tuple([
  z.enum([
    'stone',
    'wood',
    'iron',
    'moss',
    'water',
    'chalk',
    'poison',
    'cloth',
    'rust',
    'leaf',
    'pine',
    'sand',
    'snow',
    'dirt',
    'blood',
    'gold',
    'steel',
    'ceramic',
    'ochre',
    'strip',
    'signal',
  ]),
  z.number().min(0).max(1),
]);

const PersonSchema = z.strictObject({
  shape: z.literal('person'),
  garb: z.enum(['armor', 'cloak', 'robe']),
  /** What shows of the head: a face with hair, a visor, a mask, a dark hood, or a corpse's skull. */
  head: z.enum(['bare', 'visor', 'mask', 'hood', 'mohawk', 'tusks', 'dead']),
  ink: InkSchema,
  /** The hair, or the lit part of a visor or hood. */
  trim: InkSchema,
  size: z.number().min(0.5).max(1.5).optional(),
});

const OtherSchema = z.strictObject({
  shape: z.enum([
    'zombie',
    'hound',
    'brute-beast',
    'troll',
    'drake',
    'crawler',
    'flyer',
    'submersible',
    'robot',
    'turret',
    'core',
    'spirit',
  ]),
  ink: InkSchema,
  /** The lines cut into it, or its lights. */
  trim: InkSchema,
  size: z.number().min(0.5).max(1.5).optional(),
});

const FootFigureSchema = z.discriminatedUnion('shape', [PersonSchema, OtherSchema]);
/** Builds taken in turn, so a gang's members differ. */
const BuildsSchema = z.array(FootFigureSchema).min(1);

/** How everyone in a Chrome fight on foot is drawn (data/content/chrome/figures.json). */
export const ChromeFiguresSchema = z.strictObject({
  /** The gun or blade drawn for each SRD weapon. */
  weapons: z.record(
    IdSchema,
    z.enum([
      'pistol',
      'smg',
      'rifle',
      'shotgun',
      'heavy',
      'bow',
      'knife',
      'sword',
      'spear',
      'club',
      'none',
    ]),
  ),
  /** People by their SRD group, and those drawn their own way by stat block. */
  npcGroups: z.record(z.string().min(1), BuildsSchema),
  npcs: z.record(IdSchema, BuildsSchema),
  creatures: z.record(IdSchema, BuildsSchema),
  machines: z.record(IdSchema, BuildsSchema),
  sentries: z.record(IdSchema, BuildsSchema),
  /** The crew's drones, by how they move, and anyone's spirits. */
  drones: z.strictObject({ ground: BuildsSchema, fly: BuildsSchema, swim: BuildsSchema }),
  spirits: BuildsSchema,
});
export type ChromeFigures = z.infer<typeof ChromeFiguresSchema>;
export type FootBuild = z.infer<typeof FootFigureSchema>;
export type PersonBuild = z.infer<typeof PersonSchema>;
export type ArmsArt = ChromeFigures['weapons'][string];
