import {
  loadCrawl,
  loadJobs,
  loadLadder,
  loadNetworks,
  loadWastes,
} from '../../../../src/data/cwn.ts';
import type {
  FleetVehicle,
  Operator,
  Ride,
  WastesContent,
} from '../../../../src/data/schemas/cwn/index.ts';
import { createOperator } from '../../../../src/game/cwn/finalize.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from '../fixture.ts';

export const content: WastesContent = loadWastes();
export const crawl = loadCrawl();
export const ladder = loadLadder();
export const networks = loadNetworks();
export const jobs = loadJobs();
export const ctx: WastesContext = { data: cwn, rules, content, crawl, ladder, jobs, networks };

export function operator(id: string, patch: Partial<Operator> = {}): Operator {
  const made = createOperator(cwn, rules, soldier({ name: id }), id, scriptedRng([4]));
  if (!('operator' in made)) throw new Error(made.error);
  return { ...made.operator, ...patch };
}

/** A small test map: a highway along row 1, a wall on column 0, a lake at 3,0, a gate, an exit. */
export const tiny: WastesContent = {
  ...content,
  maps: [
    {
      id: 'tiny',
      name: 'Tiny',
      terrain: ['MpppLp', 'Mppppp', 'Mppppp'],
      overlay: ['......', '.=====', '.....!'],
      sites: [
        {
          id: 'gate',
          name: 'The Gate',
          kind: 'gate',
          col: 1,
          row: 1,
          services: {
            fuel: true,
            credits: true,
            workshop: { rentPerDay: 500 },
            trade: null,
            doc: null,
            codesmith: false,
          },
        },
      ],
      exits: [{ name: 'the east road', col: 5, row: 1, to: { map: 'other', col: 0, row: 0 } }],
      markup: 0,
      depth: 0,
      encounterOdds: { road: 6, ordinary: 2, dangerous: 1 },
      hideouts: [],
      encounters: [
        {
          kind: 'npc',
          id: 'unaffiliated-street-thug',
          count: 2,
          weight: 1,
          bullets: { count: 1, sides: 4, modifier: 0 },
          scrap: null,
          fuel: null,
        },
        {
          kind: 'machine',
          id: 'feral-roach',
          count: { count: 1, sides: 2, modifier: 0 },
          weight: 1,
          bullets: null,
          scrap: { count: 1, sides: 4, modifier: 0 },
          fuel: { count: 1, sides: 2, modifier: 0 },
        },
      ],
    },
    {
      id: 'other',
      name: 'Other',
      terrain: ['pp'],
      overlay: ['..'],
      sites: [],
      exits: [],
      markup: 0,
      depth: 0,
      encounterOdds: { road: 6, ordinary: 6, dangerous: 6 },
      hideouts: [],
      encounters: [
        {
          kind: 'npc',
          id: 'vicious-guard-dog',
          count: 1,
          weight: 1,
          bullets: null,
          scrap: null,
          fuel: null,
        },
      ],
    },
  ],
  start: { map: 'tiny', col: 1, row: 1 },
};
export const tinyCtx: WastesContext = {
  data: cwn,
  rules,
  content: tiny,
  crawl,
  ladder,
  jobs,
  networks,
};

/** A kept vehicle as the fleet holds it: a stolen ride with no one aboard. */
export const kept = (ride: Ride, uid = 'vehicle-1'): FleetVehicle => ({
  ...ride,
  uid,
  driver: null,
  riders: [],
  fittings: [],
  weapons: [],
  mods: [],
  backlog: {},
  factory: [],
});
