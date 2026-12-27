import { describe, expect, it } from 'vitest';
import { captiveProblems } from '../src/data/captives-check.ts';
import { loadCwnSrd, loadJobs, loadWastes } from '../src/data/cwn.ts';
import type { Captive, WastesContent, WastesRoadLine } from '../src/data/schemas/cwn/index.ts';

const cwn = loadCwnSrd();
const w = loadWastes();
const jobs = loadJobs();
const [hauler] = w.captives;
if (!hauler) throw new Error('no captives');

/** The shipped wastes with the City Edge holding these lines alone, for these captives alone. */
function broken(lines: Partial<WastesRoadLine>[], captives: Captive[]): WastesContent {
  const [map] = w.maps;
  const line = map?.encounters[0];
  if (!map || !line) throw new Error('no maps');
  return { ...w, captives, maps: [{ ...map, encounters: lines.map((l) => ({ ...line, ...l })) }] };
}
const holding = (kind: WastesRoadLine['kind'], id: string) =>
  captiveProblems(cwn, broken([{ kind, id, captive: hauler.id }], [hauler]));

describe('the shipped captives', () => {
  it('hold together, two or three to a map', () => {
    expect(captiveProblems(cwn, w)).toEqual([]);
    expect(w.maps.map((m) => m.encounters.filter((e) => e.captive && e.weight > 0).length)).toEqual(
      [3, 2, 2, 2, 2, 2],
    );
  });
});

describe('the shipped escorts', () => {
  it('set out from every map, one each', () => {
    const from = jobs.jobs
      .filter((j) => j.objectives[0]?.kind === 'escort')
      .map((j) => jobs.givers.find((g) => g.id === j.giver)?.site);
    expect(from.map((id) => w.maps.find((m) => m.sites.some((s) => s.id === id))?.id)).toEqual(
      w.maps.map((m) => m.id),
    );
  });
});

describe('the captives check', () => {
  it('flags captives no one could free or bring home', () => {
    expect(
      captiveProblems(
        cwn,
        broken(
          [{ captive: 'a' }, { captive: 'b' }, { captive: 'ghost' }],
          [
            { ...hauler, id: 'a', npc: 'nobody' },
            { ...hauler, id: 'a' },
            { ...hauler, id: 'b', destination: 'the-galleria' },
            { ...hauler, id: 'c' },
          ],
        ),
      ),
    ).toEqual([
      'captives/a: unknown npc nobody',
      'captives/a: the id is taken',
      'captives/b: the-galleria is no settlement on city-edge',
      'captives/c: no one holds them',
      'city-edge: unknown captive ghost',
    ]);
    const site = broken([{ captive: 'a' }], [{ ...hauler, id: 'a', destination: 'transit-hub' }]);
    expect(captiveProblems(cwn, site)).toHaveLength(1);
  });

  it('lets only people and their like hold one', () => {
    expect(holding('npc', 'gang-member')).toEqual([]);
    expect(holding('creature', 'orc-raider')).toEqual([]);
    expect(holding('creature', 'graced-brawler')).toEqual([]);
    for (const [kind, id] of [
      ['npc', 'vicious-guard-dog'],
      ['machine', 'feral-roach'],
      ['creature', 'rage-zombie'],
      ['creature', 'vr-trooper'],
      ['creature', 'troll'],
    ] as const)
      expect(holding(kind, id)).toEqual([`city-edge: ${id} never holds captives`]);
  });
});
