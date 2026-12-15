import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadLadder, loadWastes } from '../../../../src/data/cwn.ts';
import { ladderProblems } from '../../../../src/data/ladder-check.ts';
import type { LadderContent, WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import {
  beatBoss,
  checkCleared,
  nextRung,
  revealed,
  rungOf,
  seeEnding,
  won,
} from '../../../../src/game/cwn/crawl/ladder.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { siteHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { wastesCells } from '../../../../src/render/wastes-view.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { ctx as fullCtx, operator } from '../wastes/helpers.ts';
import { crawlCtx, testSite } from './helpers.ts';

const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
const s = (faces: number[]) => scriptedThen(faces, high);

/** The test site with a boss for the first rung on its lower level. */
const bossCtx: WastesContext = {
  ...crawlCtx,
  crawl: {
    ...crawlCtx.crawl,
    sites: crawlCtx.crawl.sites.map((x) =>
      x.id === testSite.id
        ? {
            ...x,
            levels: x.levels.map((l, i) =>
              i === 1
                ? { ...l, features: [{ kind: 'boss' as const, at: { x: 1, y: 1 }, rung: 'razor' }] }
                : l,
            ),
          }
        : x,
    ),
  },
};

const world = (c: WastesContext = fullCtx) =>
  newWastesWorld(c, [operator('a'), operator('b')], createRng('l'));

describe('the boss ladder', () => {
  it('starts at the bottom rung, hides boss sites until the intel comes, and ends at the top', () => {
    const w = world();
    expect(nextRung(fullCtx, w)?.id).toBe('razor');
    const kennel = nth(fullCtx.content.maps, 1).sites.find((x) => x.crawl === 'the-kennel');
    expect(kennel && revealed(w, kennel)).toBe(false);
    beatBoss(fullCtx, w, 'razor', createRng('xp'));
    expect(kennel && revealed(w, kennel)).toBe(true);
    expect(w.crew.every((o) => o.xp === 3 && o.level === 2)).toBe(true);
    expect(w.log).toContain('a reaches level 2!');
    expect(w.log).toContain(rungOf(fullCtx, 'razor').intel);
    for (const id of ['dogfather', 'halvorsen', 'rattlesnake'])
      beatBoss(fullCtx, w, id, createRng(id));
    expect(won(fullCtx, w)).toBe(false);
    beatBoss(fullCtx, w, 'warden', createRng('w'));
    expect([won(fullCtx, w), nextRung(fullCtx, w)]).toEqual([true, null]);
    expect(w.log).toContain('The crew earns 3 experience for smashing the core.');
    seeEnding(w);
    expect(w.ladder.ended).toBe(true);
  });

  it('keeps hidden sites off the map and out of reach', () => {
    const w = world();
    const map = nth(fullCtx.content.maps, 1);
    const kennel = map.sites.find((x) => x.crawl === 'the-kennel') as (typeof map.sites)[number];
    Object.assign(w, {
      map: map.id,
      position: { col: kennel.col, row: kennel.row },
      explored: { [map.id]: [`${kennel.col},${kennel.row}`] },
    });
    expect(siteHere(fullCtx, w)).toBeNull();
    expect(
      wastesCells(w, fullCtx.content, [], null, 10).find(
        (c) => c.site !== null || c.siteKind !== null,
      ),
    ).toBeUndefined();
    w.ladder.beaten = ['razor'];
    expect(siteHere(fullCtx, w)?.name).toBe('The Kennel');
    expect(
      wastesCells(w, fullCtx.content, [], null, 10).some(
        (c) => c.site === 'The Kennel' && c.siteKind === 'crawl',
      ),
    ).toBe(true);
  });

  it('fights a boss with guards in a crawl site, then pays the loot, the intel, and the clear', () => {
    const w = world(bossCtx);
    w.position = { col: 3, row: 1 };
    enterSite(bossCtx, w);
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    Object.assign(crawl, { level: 1, at: { x: 1, y: 0 }, facing: 's' });
    here(bossCtx, w).state.done.push('1:1,0:sentry');
    stepCrew(bossCtx, w, s([3]), 'forward');
    expect(crawl.fight).toMatchObject({ rung: 'razor', key: '1:1,1:boss', count: 3 });
    expect(w.log).toContain('Razor Kane is waiting.');
    const b = beginCrawlFight(bossCtx, w, createRng('b'));
    expect(b.combatants.filter((c) => c.side === 'enemy').map((c) => c.name)).toEqual([
      'Razor Kane',
      'Gang Member 1',
      'Gang Member 2',
      'Gang Member 3',
    ]);
    expect(w.foes).toEqual({
      'boss:razor': { met: 1, beaten: 0 },
      'npc:gang-member': { met: 1, beaten: 0 },
    });
    // Saved mid-fight and begun again after a reload, the fight isn't met twice.
    const reloaded = parseWastesWorld(wastesWorldText(w)) as typeof w;
    beginCrawlFight(bossCtx, reloaded, createRng('b'));
    expect(reloaded.foes).toEqual(w.foes);
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    const before = w.crew.map((o) => ({ level: o.level, maxHp: o.maxHp }));
    endCrawlFight(bossCtx, w, b, s([]));
    expect(w.ladder.beaten).toEqual(['razor']);
    expect(w.crew.every((o) => o.xp === 3)).toBe(true);
    expect(w.foes).toEqual({
      'boss:razor': { met: 1, beaten: 1 },
      'npc:gang-member': { met: 1, beaten: 1 },
    });
    // The levels wait to be shown, against the crew as it was before them.
    expect(w.levelUps).toEqual({ a: before[0], b: before[1] });
    expect(w.log).toContain('a reaches level 2!');
    // The test site's top level still has foes and a sentry gun: not cleared yet.
    expect(here(bossCtx, w).state.cleared).toBe(false);
    here(bossCtx, w).state.done.push('0:3,0:foes');
    checkCleared(bossCtx, w, s([]));
    expect(here(bossCtx, w).state.cleared).toBe(true);
    expect(w.crew.every((o) => o.xp === 4)).toBe(true);
    checkCleared(bossCtx, w, s([]));
    expect(w.crew.every((o) => o.xp === 4)).toBe(true);
  });

  it('wakes the Warden’s core when the crew walks in', () => {
    const coreCtx: WastesContext = {
      ...bossCtx,
      crawl: {
        ...bossCtx.crawl,
        sites: bossCtx.crawl.sites.map((x) =>
          x.id === testSite.id
            ? {
                ...x,
                levels: x.levels.map((l, i) =>
                  i === 1
                    ? {
                        ...l,
                        features: [{ kind: 'boss' as const, at: { x: 1, y: 1 }, rung: 'warden' }],
                      }
                    : l,
                ),
              }
            : x,
        ),
      },
    };
    const w = world(coreCtx);
    w.position = { col: 3, row: 1 };
    enterSite(coreCtx, w);
    Object.assign(w.crawl as object, { level: 1, at: { x: 1, y: 0 }, facing: 's' });
    stepCrew(coreCtx, w, s([]), 'forward');
    expect(w.log).toContain('The core wakes, and its guards turn as one.');
  });

  it('fights the Warden’s core with its guards', () => {
    const w = world(bossCtx);
    w.position = { col: 3, row: 1 };
    enterSite(bossCtx, w);
    (w.crawl as NonNullable<typeof w.crawl>).fight = {
      key: null,
      foes: rungOf(bossCtx, 'warden').guards,
      sentry: 'ai-core',
      rung: 'warden',
      count: 2,
    };
    const b = beginCrawlFight(bossCtx, w, createRng('b'));
    expect(b.combatants.filter((c) => c.side === 'enemy').map((c) => c.id)).toEqual([
      'kerberos-sentinel-0',
      'kerberos-sentinel-1',
      'ai-core',
    ]);
    // The core has no boss of its own to know.
    expect(Object.keys(w.foes)).toEqual(['machine:kerberos-sentinel', 'sentry:ai-core']);
  });

  it('brings older saves’ crews up to date', () => {
    const w = world();
    const old = JSON.parse(wastesWorldText(w)) as { crew: Record<string, unknown>[] };
    old.crew = old.crew.map((o) => {
      const keep = Object.entries(o).filter(
        ([k]) =>
          !['skillPoints', 'skillCredit', 'boosts', 'pendingFoci', 'pendingEdges'].includes(k),
      );
      return { ...Object.fromEntries(keep), version: 4 };
    });
    expect(parseWastesWorld(JSON.stringify(old))?.crew[0]?.version).toBe(10);
    expect(parseWastesWorld(JSON.stringify({ ...old, crew: 'x' }))).toBeNull();
  });
});

describe('ladder content', () => {
  const cwn = loadCwnSrd();
  const wastes: WastesContent = loadWastes();
  const crawl = loadCrawl();
  const ladder: LadderContent = loadLadder();

  it('ships a valid ladder', () => {
    expect(ladderProblems(cwn, wastes, crawl, ladder)).toEqual([]);
  });

  it('flags a creature boss or guards that don’t exist, and a core with two kinds of guard', () => {
    const [drone, caller, ...rest] = ladder.magic.rungs;
    const warden = nth(ladder.rungs, 4);
    if (!drone || !caller) throw new Error('missing content');
    const also = [{ ...drone.guards, id: 'ghost' }];
    const broken: LadderContent = {
      ...ladder,
      rungs: [...ladder.rungs.slice(0, 4), { ...warden, also: [warden.guards] }],
      magic: {
        ...ladder.magic,
        rungs: [
          { ...drone, boss: { name: 'X', creature: 'gang-member' } },
          { ...caller, also },
          ...rest,
        ],
      },
    };
    expect(ladderProblems(cwn, wastes, crawl, broken)).toEqual([
      'rungs/warden: a core has one kind of guard',
      'rungs/vr-drone: unknown creature gang-member',
      'rungs/spirit-caller: unknown guards ghost',
    ]);
  });

  it('flags broken rungs, bosses, and hidden sites', () => {
    const broken: LadderContent = {
      ...ladder,
      rungs: [
        {
          ...nth(ladder.rungs, 0),
          boss: { name: 'X', npc: 'nope' },
          core: 'nope',
          guards: { ...nth(ladder.rungs, 0).guards, id: 'nope' },
          site: 'the-heap',
        },
        {
          ...nth(ladder.rungs, 4),
          id: 'm',
          boss: null,
          core: null,
          guards: { ...nth(ladder.rungs, 4).guards, id: 'nope' },
        },
        { ...nth(ladder.rungs, 1), id: 'q', site: 'nowhere' },
      ],
    };
    expect(ladderProblems(cwn, wastes, crawl, broken).sort()).toEqual(
      [
        'rungs/razor: give a boss or a core',
        'rungs/razor: unknown npc nope',
        'rungs/razor: unknown core nope',
        'rungs/razor: its core needs a name',
        'rungs/razor: unknown guards nope',
        'rungs/razor: site the-heap must hold the boss once',
        'rungs/m: give a boss or a core',
        'rungs/m: unknown guards nope',
        'rungs/m: site site-zero must hold the boss once',
        'rungs/q: site nowhere must hold the boss once',
        'sites/relay-station: unknown rung halvorsen',
        'sites/the-kennel: unknown rung dogfather',
        'dead-suburbs: Halvorsen Relay Station waits on unknown rung dogfather',
        'sites/fort-rattlesnake: unknown rung rattlesnake',
        'sites/site-zero: unknown rung warden',
        'deep-wastes: Fort Rattlesnake waits on unknown rung halvorsen',
        'deep-wastes: Site Zero waits on unknown rung rattlesnake',
      ].sort(),
    );
  });
});
