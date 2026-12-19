import { describe, expect, it } from 'vitest';
import type { CrawlTrap } from '../../../../src/data/schemas/cwn/index.ts';
import { workLock } from '../../../../src/game/cwn/crawl/act.ts';
import { springTrap, wanderCheck } from '../../../../src/game/cwn/crawl/hazards.ts';
import { findHideout, hideoutSite } from '../../../../src/game/cwn/crawl/hideout-site.ts';
import { crawlSite, epochOf, here, siteUnderfoot } from '../../../../src/game/cwn/crawl/levels.ts';
import { raidCamp, takeVehicle } from '../../../../src/game/cwn/crawl/raid-camp.ts';
import { worstSneak } from '../../../../src/game/cwn/crawl/raid.ts';
import { enterSite, leaveSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { ahead, FACINGS, turn, type Cell } from '../../../../src/rules/grid.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { ctx, operator } from '../wastes/helpers.ts';
import { lead } from './helpers.ts';
import {
  besideSquare,
  byCamp,
  campOf,
  crawlOf,
  featuresOf,
  JACKALS,
  raidOf,
  raiding,
  standAt,
} from './raid-helpers.ts';

const s = (faces: number[]) => scriptedThen(faces, createRng('hooks'));
const { hideout: jackals } = campOf();

describe('a camp walked as a crawl site', () => {
  it('is one generated level with its bunks and vehicle, laid out once', () => {
    const site = crawlSite(ctx, JACKALS);
    expect(site).toEqual(hideoutSite(jackals));
    expect(site.profile).toMatchObject({ levels: 1, groups: [jackals.foes], vehicle: true });
    const w = raiding();
    w.day = 400;
    expect(epochOf(ctx, w, site)).toBe(0);
    expect(featuresOf(w, 'vehicle')).toHaveLength(1);
    expect(featuresOf(w, 'foes').length).toBeGreaterThan(0);
  });

  it('keeps a look of its own, and finds no camp by an unknown id', () => {
    expect(hideoutSite({ ...jackals, view: { style: 'shop' } }).view).toEqual({ style: 'shop' });
    expect(findHideout(ctx, 'nowhere')).toBeNull();
  });

  it('is where a loaded raid says it is only while the party stands on its hex', () => {
    const w = raiding();
    expect(siteUnderfoot(ctx, w, crawlOf(w))?.id).toBe(JACKALS);
    expect(siteUnderfoot(ctx, w, { ...crawlOf(w), site: 'nowhere' })).toBeNull();
    expect(
      siteUnderfoot(ctx, w, { ...crawlOf(w), raid: { ...raidOf(w), hideout: 'scrapjaw-camp' } }),
    ).toBeNull();
    expect(siteUnderfoot(ctx, { ...w, position: { col: 0, row: 0 } }, crawlOf(w))).toBeNull();
    expect(siteUnderfoot(ctx, { ...w, map: 'dead-suburbs' }, crawlOf(w))).toBeNull();
    expect(siteUnderfoot(ctx, w, { ...crawlOf(w), raid: null })).toBeNull();
  });

  it('leaves ordinary sites where they are', () => {
    const w = newWastesWorld(ctx, [operator('a')], createRng('site'));
    w.position = { col: 25, row: 18 };
    expect(enterSite(ctx, w)).toBeNull();
    const crawl = crawlOf(w);
    expect(siteUnderfoot(ctx, w, crawl)?.id).toBe(crawl.site);
    expect(siteUnderfoot(ctx, { ...w, position: { col: 2, row: 12 } }, crawl)).toBeNull();
  });
});

describe('a raid’s hazards', () => {
  it('rouses the camp when a lock won’t give', () => {
    const w = raiding();
    const lock = here(ctx, w).level.locks[0] as { at: { x: number; y: number }; side: 'n' };
    standAt(w, lock.at);
    crawlOf(w).facing = lock.side;
    expect(workLock(ctx, w, s([1, 1, 4]), 'pick')).toBeNull();
    expect(raidOf(w).alert).toBe(1);
    expect(w.log.at(-1)).toBe('Metal scrapes on metal. The camp is stirring.');
  });

  it('rouses the camp when a trap goes off', () => {
    const w = raiding();
    const trap = ctx.crawl.traps.find((t) => t.id === 'tripwire-shotgun') as CrawlTrap;
    springTrap(ctx, w, s([20, 1, 1, 1, 1]), trap, 'a');
    expect(raidOf(w).alert).toBe(1);
    expect(w.log.at(-1)).toBe('The blast carries. The camp is stirring.');
  });

  it('brings the whole camp down on a trap that sounds full alert', () => {
    const w = raiding();
    raidOf(w).alert = 2;
    const trap = featuresOf(w, 'trap')[0] as { at: { x: number; y: number } };
    besideSquare(w, trap.at);
    expect(stepCrew(ctx, w, s([1, 1, 20, 1, 1, 1, 1]), 'forward')).toBeNull();
    expect(crawlOf(w).fight).toMatchObject({ key: null, raid: { kind: 'alarm' } });
  });

  it('turns the wandering-foe check into the camp’s patrols', () => {
    const w = raiding();
    wanderCheck(ctx, w, s([1, 6, 6, 1, 1]));
    expect(crawlOf(w).fight?.raid?.kind).toBe('patrol');
  });

  it('rouses the camp once for a camera that sees the party', () => {
    const w = raiding();
    const camera = featuresOf(w, 'camera')[0] as { at: { x: number; y: number } };
    besideSquare(w, camera.at);
    expect(stepCrew(ctx, w, s([]), 'forward')).toBeNull();
    expect(raidOf(w).alert).toBe(1);
    expect(crawlOf(w).alerted).toBe(false);
  });
});

describe('a sentry gun in a camp', () => {
  it('starts a fight that rouses the camp like any other', () => {
    const armed = {
      ...ctx,
      content: {
        ...ctx.content,
        maps: ctx.content.maps.map((m) => ({
          ...m,
          hideouts: m.hideouts.map((h) =>
            h.id === JACKALS ? { ...h, layout: { ...h.layout, sentries: 1, cameras: 0 } } : h,
          ),
        })),
      },
    };
    const w = byCamp();
    expect(raidCamp(armed, w)).toBeNull();
    const h = here(armed, w);
    const sentry = h.level.features.find((f) => f.kind === 'sentry') as { at: Cell };
    const side = FACINGS.find(
      (f) => h.map.edge(sentry.at, f) === 'open' && h.map.inBounds(ahead(sentry.at, f)),
    ) as (typeof FACINGS)[number];
    crawlOf(w).at = ahead(sentry.at, side);
    crawlOf(w).facing = turn(side, 'around');
    expect(stepCrew(armed, w, s([]), 'forward')).toBeNull();
    expect(crawlOf(w).fight).toMatchObject({ sentry: 'sentry-rifle', foes: null });
    expect(raidOf(w).alert).toBe(1);
    expect(w.log.slice(-2)).toEqual([
      'A sentry gun whirs round and opens fire.',
      'Guns come out. The camp is stirring.',
    ]);
  });
});

describe('the way out of a taken camp', () => {
  it('is in the vehicle while the party has it', () => {
    const w = raiding();
    standAt(w, (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at);
    takeVehicle(ctx, w, s([6, 6, 1, 1]));
    raidOf(w).pool = 0;
    const out = here(ctx, w);
    for (let y = 0; y < out.map.height; y++)
      for (let x = 0; x < out.map.width; x++)
        if (out.map.cell({ x, y }) === 'up') standAt(w, { x, y });
    expect(leaveSite(ctx, w)).toBe('drive the vehicle to the rig, or leave it');
  });

  it('counts each sneaker in the order they stand', () => {
    const w = raiding({ ops: [operator('b', { skills: {} }), lead()] });
    expect(worstSneak(ctx, w).name).toBe('b');
  });
});
