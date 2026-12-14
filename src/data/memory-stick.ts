import { z } from 'zod';
import stick from '../../data/content/chrome/memory-stick.json';
import { IdSchema } from './schemas/common.ts';

export const memoryStick = z
  .strictObject({
    id: IdSchema,
    name: z.string().min(1),
    cost: z.int().positive(),
    slots: z.int().positive(),
  })
  .parse(stick);
