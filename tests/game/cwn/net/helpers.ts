import type { Operator, SiteNetwork } from '../../../../src/data/schemas/cwn/index.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { crawlCtx, lead } from '../crawl/helpers.ts';
import { operator } from '../wastes/helpers.ts';

export const testNet: SiteNetwork = {
  site: 'test-site',
  server: 'alpha',
  security: 8,
  demons: [{ demon: 'tripwire', lines: ['alert', 'stun'] }],
  watchdog: null,
  barriers: ['safe'],
  hacksDrones: false,
  paydata: { files: 1, value: 1000, encrypted: true },
};

export const netCtx = (patch: Partial<SiteNetwork> = {}): WastesContext => ({
  ...crawlCtx,
  networks: {
    ...crawlCtx.networks,
    networks: [...crawlCtx.networks.networks, { ...testNet, ...patch }],
  },
});

export const LOADED = [
  'unlock',
  'lock',
  'deactivate',
  'hijack',
  'stun',
  'analyze',
  'decrypt',
  'glitch',
  'door',
  'camera',
  'turret',
  'datafile',
  'avatar',
];

/** A hacker with a Cranial Jack, a Beowulf deck, Program-2, and thirteen programs loaded. */
export function hacker(patch: Partial<Operator> = {}): Operator {
  const base = operator('h', {});
  return {
    ...base,
    skills: { ...base.skills, program: 2 },
    cyber: [{ id: 'cranial-jack', complication: null }],
    inventory: [...base.inventory, { kind: 'deck', id: 'beowulf', quantity: 1 }],
    deck: 'beowulf',
    programs: [...LOADED, 'barrier', 'kill', 'sabotage', 'blind'].map((id) => ({
      id,
      kind: ['door', 'camera', 'turret', 'datafile', 'avatar', 'barrier'].includes(id)
        ? ('subject' as const)
        : ('verb' as const),
      from: 'bought' as const,
    })),
    loaded: LOADED,
    ...patch,
  };
}

/** Inside the test site with a hacker and a lead; standing on the first level's stairs. */
export function inside(ctx = netCtx(), ops: Operator[] = [hacker(), lead()]) {
  const w = newWastesWorld(ctx, ops, createRng('net'));
  w.position = { col: 3, row: 1 };
  enterSite(ctx, w);
  return w;
}

/** The faces given, then the highest face of every die: checks succeed, no wanderers. */
const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
export const s = (faces: number[] = []) => scriptedThen(faces, high);
