import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { nextRung, revealed, rungOf, won } from '../../../../src/game/cwn/crawl/ladder.ts';
import { crawlSite, levelsOf, siteState } from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { placeOf } from '../../../../src/game/cwn/jobs/content.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { siteHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { at } from '../jobs/helpers.ts';
import { ctx, operator } from '../wastes/helpers.ts';

// The magical world's ladder (docs/rules-adaptation.md, Chrome Wastes: The magical world, Jobs):
// creature bosses in generated sites that restock.
const { rungs } = ctx.ladder.magic;
const rng = () => createRng('magic-ladder');
const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };

const game = (seed = 'magic') =>
  newWastesWorld(ctx, [operator('a'), operator('b')], createRng(seed), true, 'magic');

/** Where a site's bosses are now, as "level:x,y:rung". */
const bosses = (w: WastesWorld, site: string) =>
  levelsOf(ctx, w, crawlSite(ctx, site)).flatMap((l, i) =>
    l.features.flatMap((f) => (f.kind === 'boss' ? [`${i}:${f.at.x},${f.at.y}:${f.rung}`] : [])),
  );

/** Walks the crew from a neighbouring square onto its site's boss. */
function reachBoss(w: WastesWorld, site: string): void {
  at(w, site);
  if (!w.crawl) expect(enterSite(ctx, w)).toBeNull();
  const [level, cell] = nth(bosses(w, site), 0).split(':') as [string, string];
  const [x, y] = cell.split(',').map(Number) as [number, number];
  const crawl = w.crawl as NonNullable<WastesWorld['crawl']>;
  for (const [dx, dy, facing] of [
    [0, 1, 'n'],
    [-1, 0, 'e'],
    [0, -1, 's'],
    [1, 0, 'w'],
  ] as const) {
    Object.assign(crawl, { level: Number(level), at: { x: x + dx, y: y + dy }, facing });
    if (x + dx < 0 || y + dy < 0 || stepCrew(ctx, w, scriptedThen([], high), 'forward')) continue;
    return;
  }
  throw new Error('no way in');
}

function win(w: WastesWorld, b: Battle): void {
  for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
  b.winner = 'party';
  endCrawlFight(ctx, w, b, rng());
}

describe('a boss in a generated site', () => {
  it('stands once, on the last level, in every stocking until it is beaten', () => {
    for (const { id, site } of rungs)
      for (let seed = 0; seed < 25; seed++) {
        const w = game(`s${seed}`);
        for (const day of [1, 40]) {
          w.day = day;
          const last = crawlSite(ctx, site).profile?.levels as number;
          expect(bosses(w, site)).toEqual([expect.stringMatching(`^${last - 1}:\\d,\\d:${id}$`)]);
          const taken = nth(levelsOf(ctx, w, crawlSite(ctx, site)), last - 1).features.map(
            (f) => `${f.at.x},${f.at.y}`,
          );
          expect(new Set(taken).size).toBe(taken.length);
        }
        w.ladder.beaten = [id];
        expect(bosses(w, site)).toEqual([]);
      }
  });

  it('leaves the rest of the site as an older save knew it', () => {
    const w = game();
    const annex = crawlSite(ctx, 'arcology-annex');
    const { boss, ...bare } = annex.profile as NonNullable<typeof annex.profile>;
    const old = { ...ctx, crawl: { ...ctx.crawl, sites: [{ ...annex, profile: bare }] } };
    const rest = levelsOf(ctx, w, annex).map((l) => ({
      ...l,
      features: l.features.filter((f) => f.kind !== 'boss'),
    }));
    expect(boss).toBe('vr-drone');
    expect(rest).toEqual(levelsOf(old, w, crawlSite(old, 'arcology-annex')));
  });
});

describe('a creature boss', () => {
  it('fights under its own name beside two kinds of guard, pays its job, and stays dead', () => {
    const w = at(game(), 'last-haven');
    expect(takeJob(ctx, w, rng(), 'job-vr-drone')).toBeNull();
    reachBoss(w, 'arcology-annex');
    expect(w.log).toContain('The Doorman is waiting.');
    expect(w.crawl?.fight).toMatchObject({
      rung: 'vr-drone',
      count: 2,
      also: [{ foes: { id: 'vr-shambler' }, count: 1 }],
    });
    const saved = parseWastesWorld(wastesWorldText(w)) as WastesWorld;
    expect(saved.crawl?.fight).toEqual(w.crawl?.fight);
    const b = beginCrawlFight(ctx, w, rng());
    const foes = b.combatants.filter((c) => c.side === 'enemy');
    expect(foes.map((c) => [c.id, c.name])).toEqual([
      ['boss', 'The Doorman'],
      ['cannibal-zombie-0', 'Cannibal Zombie 1'],
      ['cannibal-zombie-1', 'Cannibal Zombie 2'],
      ['vr-shambler-0', 'VR Shambler 1'],
    ]);
    const { bullets } = w.stash;
    win(w, b);
    expect(w.foes).toEqual({
      'boss:vr-drone': { met: 1, beaten: 1 },
      'creature:cannibal-zombie': { met: 1, beaten: 1 },
      'creature:vr-shambler': { met: 1, beaten: 1 },
    });
    // Only the one shambler leaves bullets: not the boss or the zombies, who carry none.
    const left = w.log.find((l) => l.startsWith('The crew wins, and picks up '));
    expect(Number(left?.match(/(\d+) bullets/)?.[1])).toBeLessThanOrEqual(6);
    expect(w.ladder.beaten).toEqual(['vr-drone']);
    expect(w.quests['job-vr-drone']?.status).toBe('done');
    expect(w.stash.bullets).toBeGreaterThanOrEqual(bullets + 400);
    expect(w.log).toContain('Ines Calloway pays for The Doorman: 400 bullets, 60 scrap.');
    w.day = 60;
    expect(bosses(w, 'arcology-annex')).toEqual([]);
  });

  it.each([
    ['vr-drone', 'Ines Calloway pays for The Doorman: 400 bullets, 60 scrap.'],
    ['vr-overseer', 'Nan Oakes pays for The Overseer: 1400 bullets, 210 scrap.'],
  ])('is beaten, and paid for, when hacked over to the crew as the last foe: %s', (id, paid) => {
    const w = game();
    const rung = rungOf(ctx, id);
    const before = rungs.slice(0, rungs.indexOf(rung)).map((r) => r.id);
    w.ladder.beaten = [...before];
    w.quests[`job-${id}`] = { status: 'active', step: 0, acceptedDay: 1 };
    reachBoss(w, rung.site);
    const b = beginCrawlFight(ctx, w, rng());
    b.turn = 'party';
    const boss = nth(
      b.combatants.filter((c) => c.id === 'boss'),
      0,
    );
    const verbs = { hijack: { name: 'Hijack', access: 1, checkMod: 0 } };
    const kit = { cpu: 2, verbs, program: 2, int: 0, penalty: 0, hacker: false };
    Object.assign(
      nth(
        b.combatants.filter((c) => c.id === 'a'),
        0,
      ),
      { kit },
    );
    b.access = { a: 1 };
    for (const c of b.combatants) if (c.side === 'enemy' && c !== boss) c.status = 'dead';
    b.moraleChecked = { firstDeath: true, halfDown: true };
    expect(act(b, high, { kind: 'hack', actor: 'a', verb: 'hijack', target: 'boss' })).toBeNull();
    settle(b, high);
    expect([boss.side, boss.status, b.winner]).toEqual(['party', 'up', 'party']);
    const { bullets } = w.stash;
    endCrawlFight(ctx, w, b, rng());
    expect(w.ladder.beaten).toEqual([...before, id]);
    expect(w.quests[`job-${id}`]?.status).toBe('done');
    expect(w.log).toContain(paid);
    expect(w.stash.bullets).toBeGreaterThan(bullets);
    expect(bosses(w, rung.site)).toEqual([]);
    expect(nextRung(ctx, w)).toBe(rungs[before.length + 1]);
  });

  it('brings its spirits, which serve it by its boss id', () => {
    const w = game();
    w.ladder.beaten = ['vr-drone'];
    reachBoss(w, 'charnel-mall');
    const b = beginCrawlFight(ctx, w, rng());
    const spirits = b.combatants.filter((c) => c.spirit);
    expect(spirits.map((c) => [c.id, c.name, c.spirit?.summoner])).toEqual([
      ['boss-spirit-0', "Sister Marrow's Reaver spirit", 'boss'],
      ['boss-spirit-1', "Sister Marrow's Hex spirit", 'boss'],
    ]);
  });
});

describe('climbing the magical world’s ladder', () => {
  const placed = (id: string) => placeOf(ctx.content, rungOf(ctx, id).site).site;

  it('shows each site only once the boss before it falls, and ends with the dragon', () => {
    const w = game();
    expect(rungs.map((r) => r.id)).toEqual([
      'vr-drone',
      'spirit-caller',
      'orc-warboss',
      'vr-overseer',
      'troll-brute',
      'dragon',
    ]);
    for (const [i, rung] of rungs.entries()) {
      expect(nextRung(ctx, w)?.id).toBe(rung.id);
      expect(won(ctx, w)).toBe(false);
      expect(rungs.map((r) => revealed(w, placed(r.id)))).toEqual(rungs.map((_, j) => j <= i));
      w.ladder.beaten = [...w.ladder.beaten, rung.id];
    }
    expect([nextRung(ctx, w), won(ctx, w)]).toEqual([null, true]);
  });

  it('hides a site an older save had explored, and still gives it its boss', () => {
    const w = game();
    const roost = placed('dragon');
    at(w, 'dragon-roost');
    w.explored['dragon-wastes'] = [`${roost.col},${roost.row}`];
    siteState(ctx, w, crawlSite(ctx, 'dragon-roost')).cleared = true;
    const { quests, ...before } = w;
    expect(quests).toEqual({});
    const old = parseWastesWorld(JSON.stringify({ ...before, version: 2 })) as WastesWorld;
    expect(siteHere(ctx, old)).toBeNull();
    expect(bosses(old, 'dragon-roost')).toHaveLength(1);
    old.ladder.beaten = ['troll-brute'];
    expect(siteHere(ctx, old)?.name).toBe('The Roost');
  });

  it('meets the warboss and the dragon only as bosses', () => {
    const ordinary = [
      ...ctx.content.maps.flatMap((m) => m.encounters),
      ...ctx.crawl.sites.flatMap((s) => [
        ...s.wanderers,
        ...(s.profile?.groups ?? []),
        ...s.levels.flatMap((l) => l.features.flatMap((x) => (x.kind === 'foes' ? [x.foes] : []))),
      ]),
    ].flatMap((e) => [e, ...(e.followers ?? [])].map((x) => x.id));
    expect(ordinary).toContain('drake');
    expect(ordinary).not.toContain('orc-warboss');
    expect(ordinary).not.toContain('dragon');
  });
});
