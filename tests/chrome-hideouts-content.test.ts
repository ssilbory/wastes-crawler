import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadWastes } from '../src/data/cwn.ts';
import { hideoutProblems, lootWorth } from '../src/data/hideouts-check.ts';
import type { Hideout, WastesContent } from '../src/data/schemas/cwn/index.ts';
import { route, viewOf } from '../src/game/cwn/wastes/map.ts';
import { hexKey, type Hex } from '../src/rules/hex.ts';

const cwn = loadCwnSrd();
const w = loadWastes();
const crawl = loadCrawl();
const [first] = w.maps;
if (!first) throw new Error('no maps');
const [camp] = first.hideouts;
if (!camp) throw new Error('no camps');
const none = { bullets: null, scrap: null, components: null, fuel: null, items: [], implants: [] };

/** The first map with its camps swapped for these. */
const withCamps = (hideouts: Hideout[]): WastesContent => ({
  ...w,
  maps: [{ ...first, hideouts }, ...w.maps.slice(1)],
});

describe('the shipped raider camps', () => {
  it('hold together: three a map, held harder and paying more the deeper they are', () => {
    expect(hideoutProblems(cwn, w, crawl)).toEqual([]);
    for (const m of w.maps) {
      const held = w.magicMaps.includes(m.id) ? [9, 10, 14] : [10, 13, 19];
      expect(m.hideouts.map((h) => [h.defenders, h.lead])).toEqual(
        Array(3).fill([held[m.depth], [100, 200, 300][m.depth]]),
      );
    }
  });

  it('pay loot worth at least twice the marked-up lead', () => {
    for (const m of w.maps)
      for (const h of m.hideouts)
        expect(lootWorth(cwn, w, h.loot)).toBeGreaterThanOrEqual(
          (2 * h.lead * (100 + m.markup)) / 100,
        );
  });
});

// Slow under coverage on a busy machine: every route on every map.
describe('the camps on each map', { timeout: 60_000 }, () => {
  it('cut no way between two places the rig drives to', () => {
    for (const m of w.maps) {
      const view = viewOf(w, m.id);
      const camps = new Set(m.hideouts.map(hexKey));
      const around = { ...view, passable: (h: Hex) => view.passable(h) && !camps.has(hexKey(h)) };
      const places = [...m.sites, ...m.exits].filter((p) => !camps.has(hexKey(p)));
      for (const a of places)
        for (const b of places) {
          if (!route(view, a, b, w.travel)) continue;
          expect(
            route(around, a, b, w.travel),
            `${m.id}: ${hexKey(a)} to ${hexKey(b)}`,
          ).not.toBeNull();
        }
    }
  });
});

describe('the camps check', () => {
  it('flags a map without three camps', () => {
    expect(hideoutProblems(cwn, withCamps([camp]), crawl)).toEqual([
      `${first.id}: 1 hideouts, not 3`,
    ]);
  });

  it('flags ids taken, bad ground, shared hexes, and unknown foes, vehicles, traps, and goods', () => {
    const site = first.sites[0] as (typeof first.sites)[number];
    const siteId = crawl.sites[0]?.id as string;
    const bad: Hideout[] = [
      { ...camp, id: siteId, col: site.col, row: site.row },
      { ...camp, id: 'off', col: 999, row: 0, vehicle: 'hovercraft' },
      {
        ...camp,
        id: 'odd',
        col: site.col,
        row: site.row,
        foes: {
          ...camp.foes,
          kind: 'machine',
          id: 'nothing',
          ride: { model: 'car', fittings: [], weapons: [], crew: 1 },
        },
        layout: { ...camp.layout, trapKinds: ['nope'], sentryKinds: ['nada'] },
        loot: { ...none, items: [{ kind: 'gear', id: 'unobtainium', odds: 1 }] },
      },
    ];
    const at = (id: string) => `${first.id}/${id}`;
    const lead = Math.ceil((camp.lead * (100 + first.markup)) / 100);
    expect(hideoutProblems(cwn, withCamps(bad), crawl)).toEqual([
      `${at(siteId)}: the id is taken`,
      `${at(siteId)}: on a site or an exit`,
      `${at(siteId)}: shares its hex`,
      `${at('off')}: off the map or on impassable land`,
      `${at('off')}: unknown vehicle hovercraft`,
      `${at('odd')}: on a site or an exit`,
      `${at('odd')}: shares its hex`,
      `${at('odd')}: unknown machine nothing`,
      `${at('odd')}: foes inside don't ride`,
      `${at('odd')}: machines can't be snuck past`,
      `${at('odd')}: unknown trap nope`,
      `${at('odd')}: unknown sentry nada`,
      `${at('odd')}: unknown gear unobtainium`,
      `${at('odd')}: loot worth less than twice the $${lead} lead`,
    ]);
  });

  it('counts goods at the trade post’s price, and components and cyber as nothing', () => {
    const rifle = cwn.weapons.find((x) => (x.cost ?? 0) > 0) as { id: string; cost: number };
    expect(
      lootWorth(cwn, w, {
        ...none,
        bullets: { count: 1, sides: 1, modifier: 1 },
        scrap: { count: 1, sides: 1, modifier: 0 },
        fuel: { count: 2, sides: 1, modifier: 0 },
        components: { count: 9, sides: 1, modifier: 0 },
        items: [
          { kind: 'weapon', id: rifle.id, odds: 2 },
          { kind: 'gear', id: 'nothing', odds: 1 },
        ],
      }),
    ).toBe(
      2 * w.currency.bullet +
        w.currency.scrap +
        2 * w.fuel.unitPrice +
        (rifle.cost * w.market.sellPercent) / 100 / 2,
    );
    expect(lootWorth(cwn, w, { ...none, bullets: { count: 1, sides: 1, modifier: -5 } })).toBe(0);
  });
});
