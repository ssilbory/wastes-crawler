// What hacking leaves in the crawl (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Networks): devices one-shot programs turned off or opened, devices ongoing programs hold while the
// hacker stays jacked in, and levels sealed against wanderers.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';

/** Ongoing Verbs that keep a camera from alerting and a sentry gun from firing on the crew (4.3.4). */
const QUIETING = ['blind', 'delude', 'glitch', 'hijack'];

/** A program the hacker is running on a node right now. */
export const running = (w: WastesWorld, siteId: string, key: string, verbs: readonly string[]) =>
  w.net?.site === siteId && w.net.running.some((r) => r.node === key && verbs.includes(r.verb));

/** A device that can't see or shoot the crew: off, sabotaged, or held by an ongoing program. */
export function deviceQuiet(w: WastesWorld, siteId: string, key: string): boolean {
  const state = w.sites[siteId]?.net.devices[key]?.state;
  return state === 'off' || state === 'sabotaged' || running(w, siteId, key, QUIETING);
}

/** A sentry gun the hacker holds with Hijack: it fights for the crew (4.3.4). */
export const hijacked = (w: WastesWorld, siteId: string, key: string): boolean =>
  running(w, siteId, key, ['hijack']);

/** A device a program unlocked (doors and safes). */
export const unlockedDevice = (w: WastesWorld, siteId: string, key: string): boolean =>
  w.sites[siteId]?.net.devices[key]?.state === 'unlocked';

/** A level the hacker sealed: no wandering foes reach it (Sam's call). */
export const sealedLevel = (w: WastesWorld, siteId: string, level: number): boolean =>
  w.sites[siteId]?.net.sealed.includes(level) ?? false;
