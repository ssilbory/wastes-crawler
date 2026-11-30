import type { CrawlSite, Operator, WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from '../wastes/helpers.ts';

const D = (count: number, sides: number) => ({ count, sides, modifier: 0 });
const none = { bullets: null, scrap: null, components: null, fuel: null, items: [], implants: [] };
const thugs = {
  kind: 'npc' as const,
  id: 'unaffiliated-street-thug',
  count: 2,
  weight: 1,
  bullets: D(1, 1),
  scrap: null,
  fuel: null,
};

/** A two-level test site: a cache, a safe, a trap, a camera, a terminal, foes behind a lock; a sentry below. */
export const testSite: CrawlSite = {
  id: 'test-site',
  name: 'Test Site',
  kind: 'ruin',
  profile: null,
  wanderers: [thugs],
  levels: [
    {
      id: 'top',
      name: 'Top',
      rows: ['+-+-+-+-+', '|<    l |', '+ + + + +', '|     |>|', '+-+-+-+-+'],
      locks: [{ at: { x: 2, y: 0 }, side: 'e', difficulty: 8 }],
      features: [
        {
          kind: 'cache',
          at: { x: 1, y: 0 },
          loot: {
            bullets: D(1, 1),
            scrap: D(2, 1),
            components: D(1, 1),
            fuel: D(1, 1),
            items: [
              { kind: 'gear', id: 'binoculars', odds: 1 },
              { kind: 'gear', id: 'lockpicks', odds: 1 },
            ],
            implants: [{ id: 'skinmod', odds: 1 }],
          },
        },
        { kind: 'safe', at: { x: 0, y: 1 }, difficulty: 8, loot: { ...none, scrap: D(5, 1) } },
        { kind: 'trap', at: { x: 1, y: 1 }, trap: 'tripwire-shotgun' },
        { kind: 'camera', at: { x: 2, y: 1 } },
        { kind: 'terminal', at: { x: 2, y: 0 } },
        { kind: 'foes', at: { x: 3, y: 0 }, foes: thugs },
      ],
    },
    {
      id: 'bottom',
      name: 'Bottom',
      rows: ['+-+-+', '|<  |', '+ + +', '|   |', '+-+-+'],
      locks: [],
      features: [{ kind: 'sentry', at: { x: 1, y: 0 }, sentry: 'sentry-rifle' }],
    },
  ],
};

const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [
    {
      ...map,
      sites: [
        ...map.sites,
        {
          id: 'test-site-site',
          name: 'Test Site',
          kind: 'crawl',
          col: 3,
          row: 1,
          services: {
            fuel: false,
            credits: false,
            workshop: null,
            trade: null,
            doc: null,
            codesmith: false,
          },
          crawl: 'test-site',
        },
      ],
    },
    nth(tiny.maps, 1),
  ],
};
export const crawlCtx: WastesContext = {
  ...tinyCtx,
  content,
  crawl: { ...tinyCtx.crawl, sites: [...tinyCtx.crawl.sites, testSite] },
};

/** A skilled lead with lockpicks, tools, and a medkit, and a green hand. */
export function lead(patch: Partial<Operator> = {}): Operator {
  const a = operator('a', {
    skills: { notice: 1, fix: 1, sneak: 1, exert: 1, heal: 1, shoot: 1 },
    ...patch,
  });
  return {
    ...a,
    inventory: [
      ...a.inventory,
      { kind: 'gear', id: 'lockpicks', quantity: 1 },
      { kind: 'gear', id: 'kit-basic-tools', quantity: 1 },
      { kind: 'gear', id: 'kit-medkit', quantity: 1 },
    ],
  };
}

export function atSite(ops: Operator[] = [lead(), operator('b', { skills: {} })], ctx = crawlCtx) {
  const w = newWastesWorld(ctx, ops, createRng('crawl'));
  w.position = { col: 3, row: 1 };
  return w;
}
