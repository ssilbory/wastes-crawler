// World save migrations: each upgrades a save from version n to n + 1 (save.ts loads them).
import type { Migrations, Raw } from '../character/io.ts';
import { NO_HARDCORE } from '../../data/schemas/hardcore.ts';
import { EARLY_WORLD_MIGRATIONS } from './save-migrations-early.ts';

/** Upgrades a world save from version n to n + 1, keyed by n. */
export const WORLD_MIGRATIONS: Migrations = {
  ...EARLY_WORLD_MIGRATIONS,
  // Version 32 adds mounts: none kept yet.
  31: (raw) => ({ ...raw, schemaVersion: 32, mounts: [] }),
  // Version 33 gives Purge Ailment one try per Healer on each Frailty, and adds lingering poison
  // and disease: no one has tried yet, and no one is Poisoned or sick.
  32: (raw) => {
    const untried = (list: unknown) =>
      Array.isArray(list)
        ? (list as Raw[]).map((m) => ({ ...m, purgeTries: [], poisoned: false, disease: null }))
        : list;
    return {
      ...raw,
      schemaVersion: 33,
      members: untried(raw.members),
      benched: untried(raw.benched),
    };
  },
  // Version 34 adds custom overland maps: older worlds are on the campaign's regions.
  33: (raw) => ({ ...raw, schemaVersion: 34, map: null }),
  // Version 35 keeps the party's dungeon maps between visits: none kept yet.
  34: (raw) => ({ ...raw, schemaVersion: 35, charted: {} }),
  // Version 36 adds realms: older worlds are on the campaign or a custom map.
  35: (raw) => ({ ...raw, schemaVersion: 36, realm: null }),
  // Version 37 ships the Sealed Vale as a realm: a world begun on its map plays as the realm.
  36: (raw) =>
    (raw.map as Raw | null)?.id === 'sealed-vale'
      ? { ...raw, schemaVersion: 37, map: null, realm: 'sealed-vale' }
      : { ...raw, schemaVersion: 37 },
  // Version 38 adds trade-route maps: none bought yet.
  37: (raw) => ({ ...raw, schemaVersion: 38, routes: {} }),
  // Version 39 adds the Wastes' warlords: none fallen yet.
  38: (raw) => ({ ...raw, schemaVersion: 39, warlords: [] }),
  // Version 40 adds alchemists: none called on yet, and nothing brewing to order.
  39: (raw) => ({ ...raw, schemaVersion: 40, alchemists: {}, brewOrders: [] }),
  // Version 41 adds countersigns found in pieces (the Warden's): none found yet.
  40: (raw) => ({ ...raw, schemaVersion: 41, pieces: [] }),
  // Version 42 adds realm endings: none reached yet.
  41: (raw) => ({ ...raw, schemaVersion: 42, realmEnd: null }),
  // Version 43 renames the vorpal hare the death hare (Sam's call), wherever a save names it.
  42: (raw) => ({
    ...(JSON.parse(JSON.stringify(raw).replaceAll('"vorpal-hare"', '"death-hare"')) as Raw),
    schemaVersion: 43,
  }),
  // Version 44 makes a fallen party's PCs lost for good (Sam's call): none lost yet.
  43: (raw) => ({ ...raw, schemaVersion: 44, lost: [] }),
  // Version 45 adds hidden sites, placed by a seed from the saved stream's state: none found yet.
  44: (raw) => ({
    ...raw,
    schemaVersion: 45,
    sites: {
      // A damaged save without a stream fails its own checks later; it needs only some seed here.
      seed: ((Number((raw.rng as unknown[] | undefined)?.[0]) >>> 0) % 2147483646) + 1,
      found: [],
      done: [],
    },
  }),
  // Version 46 adds water (Sam's call: Water and fuel): a full water die, and no one Thirsty.
  45: (raw) => {
    const dry = (list: unknown) =>
      Array.isArray(list) ? (list as Raw[]).map((m) => ({ ...m, thirsty: false })) : list;
    return {
      ...raw,
      schemaVersion: 46,
      water: 12,
      dryDay: false,
      members: dry(raw.members),
      benched: dry(raw.benched),
    };
  },
  // Version 47 adds Die Hard's daily escape from a felling blow: no one has used it yet.
  46: (raw) => {
    const fresh = (list: unknown) =>
      Array.isArray(list) ? (list as Raw[]).map((m) => ({ ...m, lastStandDay: null })) : list;
    return {
      ...raw,
      schemaVersion: 47,
      members: fresh(raw.members),
      benched: fresh(raw.benched),
    };
  },
  // Version 48 adds shop stock and salvage (Sam's calls): nothing sold out, no scrap yet.
  47: (raw) => ({ ...raw, schemaVersion: 48, shops: {}, scrap: {} }),
  // Version 49 adds what Query the Skull has located, underground and on charts: nothing yet.
  48: (raw) => {
    const d = raw.dungeon as Raw | null | undefined;
    const charted = raw.charted as Record<string, Raw>;
    return {
      ...raw,
      schemaVersion: 49,
      dungeon: d && { ...d, located: {} },
      charted: Object.fromEntries(
        Object.entries(charted).map(([id, c]) => [id, { ...c, located: {} }]),
      ),
    };
  },
  // Version 50 adds surrender (Phase 19): no one has surrendered yet.
  49: (raw) => ({ ...raw, schemaVersion: 50, surrendered: null }),
  // Version 51 adds major projects (Phase 22): none under way. The Renown already earned is counted
  // on loading, where the content is known (save.ts, Sam's call: count what's done).
  50: (raw) => ({ ...raw, schemaVersion: 51, renown: 0, majorProjects: {} }),
  // Version 52 adds building work, faction help, and lingering trouble to major projects (Phase 22b).
  51: (raw) => ({
    ...raw,
    schemaVersion: 52,
    majorProjects: Object.fromEntries(
      Object.entries((raw.majorProjects ?? {}) as Record<string, Raw>).map(([id, p]) => [
        id,
        { ...p, daysLeft: null, help: [], trouble: null, shutUntil: null },
      ]),
    ),
  }),
  // Version 53 adds institutions' specialists (Phase 22c): none settled yet.
  52: (raw) => ({
    ...raw,
    schemaVersion: 53,
    majorProjects: Object.fromEntries(
      Object.entries(raw.majorProjects as Record<string, Raw>).map(([id, p]) => [
        id,
        { ...p, specialist: null },
      ]),
    ),
  }),
  // Version 54 adds Workings (Phase 22d): none under way.
  53: (raw) => ({ ...raw, schemaVersion: 54, workings: [] }),
  // Version 55 turns raids into sieges (Phase 23a): a pending raid is dropped, and its faction's
  // next Attack on the settlement begins a siege instead.
  54: (raw) => {
    const out: Raw = { ...raw, schemaVersion: 55, sieges: [] };
    delete out.raid;
    return out;
  },
  // Version 56 adds locked vaults and boss chests: none lie anywhere yet.
  55: (raw) => ({ ...raw, schemaVersion: 56, chests: [] }),
  // Version 57 lets the Sealed Vale's freed specialists wait at home for their institution: none yet.
  56: (raw) => ({ ...raw, schemaVersion: 57, waiting: [] }),
  // Version 58 lets a freed captive wait while the party makes room for them: none waits yet.
  57: (raw) => ({ ...raw, schemaVersion: 58, freedCaptive: null }),
  // Version 59 makes crafters more like PCs: a smith's month keeps plain ready-made work (none drawn
  // in a month already under way), and wizards trade and take orders (none called on yet).
  58: (raw) => ({
    ...raw,
    schemaVersion: 59,
    // A missing list is left for the schema to report.
    ...(raw.craftsmen
      ? {
          craftsmen: Object.fromEntries(
            Object.entries(raw.craftsmen as Record<string, Raw>).map(([id, st]) => [
              id,
              { ...st, goods: [] },
            ]),
          ),
        }
      : {}),
    wizards: {},
    wizardOrders: [],
  }),
  // Version 60 adds hardcore options: all off.
  59: (raw) => ({ ...raw, schemaVersion: 60, hardcore: { ...NO_HARDCORE } }),
  // Version 61 lets a pickup wait on the party to choose what to leave behind: none waits yet.
  60: (raw) => ({ ...raw, schemaVersion: 61, laden: null }),
  // Version 62 lets Query the Skull mark the stairs, underground and on charts: none marked yet.
  61: (raw) => {
    const d = raw.dungeon as Raw | null | undefined;
    const charted = raw.charted as Record<string, Raw>;
    return {
      ...raw,
      schemaVersion: 62,
      dungeon: d && { ...d, stairs: {} },
      charted: Object.fromEntries(
        Object.entries(charted).map(([id, c]) => [id, { ...c, stairs: {} }]),
      ),
    };
  },
};
