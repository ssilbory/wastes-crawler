// A crawl site's network and a hacker's session in it, in a Chrome Wastes save.
import { z } from 'zod';
import { IdSchema } from '../common.ts';

const CellSchema = z.strictObject({ x: z.int().min(0), y: z.int().min(0) });

/** One device's state in a network: what a one-shot program did, until when (null for good). */
const DeviceStateSchema = z.strictObject({
  state: z.enum(['off', 'sabotaged', 'unlocked', 'locked']),
});

/** What's been done to a crawl site's network (4.1.4, 4.1.5, 4.2). */
export const NetStateSchema = z.strictObject({
  /** Devices by key, as one-shot programs left them. */
  devices: z.record(z.string(), DeviceStateSchema),
  /** Alert the Network actions taken (two set off the alert), and botched checks (two make one). */
  alertSteps: z.int().min(0),
  botches: z.int().min(0),
  /** Defenders fragged (Demons) or knocked out (watchdogs), until this mission minute. */
  fragged: z.record(z.string(), z.int().min(0)),
  /** Damage each defender has taken. */
  damage: z.record(z.string(), z.int().min(0)),
  /** Datafiles copied out of each level's server, and decrypted there. */
  files: z.record(z.string(), z.strictObject({ taken: z.int().min(0), decrypted: z.int().min(0) })),
  /** Levels Analyzed (map, traps, foes shown) and sealed against wanderers. */
  analyzed: z.array(z.int().min(0)),
  sealed: z.array(z.int().min(0)),
});
export type NetState = z.infer<typeof NetStateSchema>;

/** A hacker jacked into a network (4.1.2, 4.2): where, how, this round's actions, and what runs. */
export const NetSessionSchema = z.strictObject({
  site: IdSchema,
  level: z.int().min(0),
  hacker: IdSchema,
  /** The node the avatar is in: "server" or a device key. */
  node: z.string(),
  via: z.enum(['cable', 'wireless', 'remote']),
  /** The jack point: the device or terminal's square. */
  jack: z.strictObject({ level: z.int().min(0), at: CellSchema }),
  round: z.int().min(1),
  main: z.boolean(),
  move: z.boolean(),
  /** The Hacker Edge's free cyberspace Main Action (4.2.3), used this round. */
  free: z.boolean(),
  /** Deck Shielding left (3.7.0). */
  shield: z.int().min(0),
  /** Ongoing programs: the verb, subject, and the node they hold. */
  running: z.array(
    z.strictObject({
      verb: IdSchema,
      subject: IdSchema,
      node: z.string(),
      /** Glitch runs out after this round (4.3.4). */
      until: z.int().min(1).nullable(),
    }),
  ),
  /** Knocked out by Stun: unconscious until this mission minute (4.1.5). */
  outUntil: z.int().min(0).nullable(),
  log: z.array(z.string()),
});
export type NetSession = z.infer<typeof NetSessionSchema>;
