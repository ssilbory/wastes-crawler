import { z } from 'zod';
import { IdSchema } from '../common.ts';

/** 4.4.1.1: the command lines a Demon (or watchdog) follows here, top first. */
export const NetCommandSchema = z.enum(['alert', 'stun', 'kill-unconscious']);
export type NetCommand = z.infer<typeof NetCommandSchema>;

/** The kinds of device a crawl site's network links to its server. */
export const NetDeviceKindSchema = z.enum(['camera', 'sentry', 'door', 'safe']);
export type NetDeviceKind = z.infer<typeof NetDeviceKindSchema>;

/**
 * A crawl site's network (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Networks): its
 * server class (4.5.0), security difficulty (4.2.5), the Demons and watchdog in the server node
 * (4.4), the device kinds behind barriers, and the paydata on each level's server.
 */
export const SiteNetworkSchema = z.strictObject({
  site: IdSchema,
  server: IdSchema,
  security: z.int().min(6).max(14),
  demons: z.array(z.strictObject({ demon: IdSchema, lines: z.array(NetCommandSchema).min(1) })),
  watchdog: z
    .strictObject({ watchdog: IdSchema, lines: z.array(NetCommandSchema).min(1) })
    .nullable(),
  barriers: z.array(NetDeviceKindSchema),
  /** Its watchdog also hacks the crew's drones in fights there (Sam's call: the Warden). */
  hacksDrones: z.boolean().default(false),
  paydata: z.strictObject({
    /** Datafiles on each level's server. */
    files: z.int().min(0),
    /** Dollars each is worth. */
    value: z.int().min(0),
    /** Needs Decrypt before it can be copied. */
    encrypted: z.boolean(),
  }),
});
export type SiteNetwork = z.infer<typeof SiteNetworkSchema>;

export const NetworkContentSchema = z.strictObject({
  rules: z.strictObject({
    /** Sam's call: cyberspace rounds that make a minute of mission time. */
    roundsPerMinute: z.int().min(1),
    /** Squares a wireless link reaches down an open corridor (30 m, 4.1.2). */
    wirelessRange: z.int().min(1),
    /** 4.1.5: minutes a Demon stays fragged; minutes a knocked-out hacker stays down. */
    fraggedMinutes: z.int().min(1),
    unconsciousMinutes: z.int().min(1),
    /** Paydata sells for this share of its worth, or in full in credits where credits are taken. */
    sellPercent: z.int().min(1).max(100),
    /** Sam's call: what a remote link kit costs at a codesmith, before the markup. */
    remoteLinkCost: z.int().min(1),
    /** Sam's call (7d): how much harder than the site's security the Warden core is to Sabotage. */
    coreBonus: z.int().min(0),
  }),
  networks: z.array(SiteNetworkSchema),
});
export type NetworkContent = z.infer<typeof NetworkContentSchema>;
