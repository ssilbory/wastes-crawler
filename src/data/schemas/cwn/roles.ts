import { z } from 'zod';
import { IdSchema } from '../common.ts';

const WaySchema = z.enum(['rusher', 'shooter']);
/** How a foe fights on foot; a leader fights as one or the other, and the rest look to them. */
export const FoeRoleSchema = z.union([WaySchema, z.strictObject({ leader: WaySchema })]);

const RolesSchema = z.record(IdSchema, FoeRoleSchema);
/**
 * The foes whose role isn't what their weapons say (data/content/chrome/foe-roles.json). A rung's
 * boss goes by the rung, over its stat block or creature.
 */
export const FoeRolesSchema = z.strictObject({
  npcs: RolesSchema,
  creatures: RolesSchema,
  machines: RolesSchema,
  rungs: RolesSchema,
});
export type FoeRole = z.infer<typeof FoeRoleSchema>;
export type FoeRoles = z.infer<typeof FoeRolesSchema>;
