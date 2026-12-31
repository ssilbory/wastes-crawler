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

  it('flags heavy weapons no one could turn on a vehicle, or that everyone would carry', () => {
    const drive = { aboard: 1, waveSize: 2, waveEvery: 2 };
    const heavy = (weapon: string, count = 1) => ({ ...drive, heavy: { weapon, count } });
    const problemsWith = (own: Hideout['drive']) =>
      hideoutProblems(
        cwn,
        withCamps(first.hideouts.map((h) => (h.id === camp.id ? { ...h, drive: own } : h))),
        crawl,
      );
    const at = `${first.id}/${camp.id}`;
    expect(problemsWith(heavy('anti-materiel-rifle', camp.defenders - 1))).toEqual([]);
    expect(problemsWith(heavy('blunderbuss'))).toEqual([`${at}: unknown heavy weapon blunderbuss`]);
    expect(problemsWith(heavy('rifle'))).toEqual([
      `${at}: rifle isn't a heavy weapon`,
      `${at}: rifle isn't made to hurt vehicles`,
    ]);
    expect(problemsWith(heavy('grnd-launcher'))).toEqual([
      `${at}: grnd-launcher has no damage or range to shoot`,
      `${at}: grnd-launcher isn't made to hurt vehicles`,
    ]);
    const everyone = `${at}: everyone who comes out would carry the anti-materiel-rifle`;
    expect(problemsWith(heavy('anti-materiel-rifle', camp.defenders))).toEqual([everyone]);
    expect(problemsWith({ ...heavy('anti-materiel-rifle', 4), out: 4 })).toEqual([everyone]);
  });

  it('checks each depth’s own heavy weapons against the camps that go by them', () => {
    const armed = (count: number) => ({
      aboard: 1,
      waveSize: 2,
      waveEvery: 2,
      heavy: { weapon: 'anti-materiel-rifle', count },
    });
    const plain = w.raids.drive.plain.map((d, depth) => (depth === 0 ? armed(50) : d));
    const raids = { ...w.raids, drive: { plain, magic: [armed(50)] } };
    // Every shipped camp has its own numbers, so no one goes by these.
    expect(hideoutProblems(cwn, { ...w, raids }, crawl)).toEqual([]);
    const maps = w.maps.map((m) => ({
      ...m,
      hideouts: m.hideouts.map((h) => ({ ...h, drive: undefined })),
    }));
    const over = 'everyone who comes out would carry the anti-materiel-rifle';
    expect(hideoutProblems(cwn, { ...w, raids, maps }, crawl)).toEqual([
      `raids/plain/0: ${over}`,
      `raids/magic/0: ${over}`,
    ]);
    const bad = { ...armed(1), heavy: { weapon: 'blunderbuss', count: 1 } };
    const unknown = { ...w.raids, drive: { plain: [bad], magic: w.raids.drive.magic } };
    expect(hideoutProblems(cwn, { ...w, raids: unknown }, crawl)).toEqual([
      'raids/plain/0: unknown heavy weapon blunderbuss',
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
