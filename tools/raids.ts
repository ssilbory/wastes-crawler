// pnpm raids: a bot raids each depth's camps by night and by day, many seeds (Raider camps).
//   pnpm raids -- --runs 500 --seed raids
import type { Hideout, WastesWorld } from '../src/data/schemas/cwn/index.ts';
import { autoResolve, toPartyTurn } from '../src/game/cwn/combat/ai.ts';
import { gainXp } from '../src/game/cwn/advance.ts';
import { beginCrawlFight, endCrawlFight } from '../src/game/cwn/crawl/fight.ts';
import { featureKey, here, liveAt, lockKey } from '../src/game/cwn/crawl/levels.ts';
import { disarmTrap, workLock } from '../src/game/cwn/crawl/act.ts';
import { slipPast, strikeFirst, vehicleParked } from '../src/game/cwn/crawl/raid.ts';
import { driveToRig, raidCamp, takeVehicle } from '../src/game/cwn/crawl/raid-camp.ts';
import { driveHome, driveProblem } from '../src/game/cwn/wastes/ride-home.ts';
import { camp } from '../src/game/cwn/wastes/travel.ts';
import { stepCrew, turnCrew } from '../src/game/cwn/crawl/walk.ts';
import { recruitStarterCrew } from '../src/game/cwn/starter-crew.ts';
import { leadPrice, ridePrice } from '../src/game/cwn/wastes/hideouts.ts';
import { leaveRig } from '../src/game/cwn/wastes/leave.ts';
import { viewOf } from '../src/game/cwn/wastes/map.ts';
import { purseWorth } from '../src/game/cwn/wastes/money.ts';
import { newWastesWorld } from '../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../src/rules/cwn/advancement.ts';
import { cellKey, type Cell } from '../src/rules/grid.ts';
import { facingTo, gridPath, turnTo } from '../src/rules/grid-path.ts';
import { neighbors } from '../src/rules/hex.ts';
import { createRng, type Rng } from '../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../src/ui/chrome/data.ts';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const RUNS = Number(arg('runs', '500'));
const SEED = arg('seed', 'raids');
const LEVELS = [1, 3, 5];

const crewAt = (level: number, magic: boolean) => {
  const { roster } = recruitStarterCrew(ctx.data, ctx.rules, starterCrew, [], magic);
  const rng = createRng(`${SEED}-crew-${level}-${magic}`);
  return roster.map((o) => gainXp(ctx.data, ctx.rules, o, FAST_XP[level - 1] ?? 0, rng));
};

/** A crew parked beside the camp and on foot on its hex, at night or by day. */
function atCamp(h: Hideout, mapId: string, level: number, night: boolean, rng: Rng): WastesWorld {
  const magic = ctx.content.magicMaps.includes(mapId);
  const w = newWastesWorld(ctx, crewAt(level, magic), rng, magic, magic ? 'magic' : 'wastes');
  w.map = mapId;
  const view = viewOf(ctx.content, mapId);
  w.position = neighbors(h).find((x) => view.inside(x) && view.passable(x)) as typeof w.position;
  w.stash.bullets = 400;
  if (leaveRig(ctx, w, { stay: [], bullets: 300, fuel: 0 })) throw new Error('can’t leave the rig');
  w.position = { col: h.col, row: h.row };
  w.leads = [h.id];
  w.steps = night ? ctx.content.raids.nightStep : 1;
  return w;
}

/** One step toward the target: a lock in the way is picked, then forced. */
function stepToward(w: WastesWorld, rng: Rng, to: Cell): boolean {
  const h = here(ctx, w);
  const path = gridPath(
    h.crawl.at,
    to,
    () => true,
    (c, side) => ['open', 'door'].includes(h.map.edge(c, side)),
  );
  const next = path?.[0];
  if (!next) return false;
  const turn = turnTo(h.crawl.facing, facingTo(h.crawl.at, next));
  if (turn) turnCrew(w, turn);
  const { at, facing } = h.crawl;
  if (h.map.locked(at, facing) && !h.state.unlocked.includes(lockKey(h.crawl.level, at, facing)))
    return workLock(ctx, w, rng, 'pick') === null || workLock(ctx, w, rng, 'force') === null;
  // A spotted trap ahead is disarmed, or set off trying.
  return stepCrew(ctx, w, rng, 'forward') === null || disarmTrap(ctx, w, rng) === null;
}

type Outcome = { won: boolean; lost: boolean; profit: number; fights: number; ride: boolean };

function raid(h: Hideout, mapId: string, level: number, night: boolean, n: number): Outcome {
  const rng = createRng(`${SEED}-${h.id}-${level}-${night}-${n}`);
  const w = atCamp(h, mapId, level, night, rng);
  const before = purseWorth(ctx, w) + leadPrice(ctx, w, h);
  if (raidCamp(ctx, w)) throw new Error('can’t raid');
  let fights = 0;
  for (let i = 0; i < 500 && w.crawl && !w.over; i++) {
    const crawl = w.crawl;
    if (crawl.fight?.raid?.sneaked) {
      if (vehicleParked(crawl)) slipPast(w);
      else strikeFirst(ctx, w);
      continue;
    }
    if (crawl.fight) {
      const b = beginCrawlFight(ctx, w, rng);
      toPartyTurn(b, rng);
      autoResolve(b, rng);
      endCrawlFight(ctx, w, b, rng);
      fights++;
      continue;
    }
    if (w.hideouts[h.id]?.taken) {
      if (crawl.raid?.ride && !driveProblem(ctx, w)) driveToRig(ctx, w, rng);
      // A drive the night cut short goes on after a night's camp.
      for (let n = 0; w.away?.ride && !w.over && !w.encounter && n < 5; n++) {
        camp(ctx, w, rng);
        driveHome(ctx, w, rng);
      }
      break;
    }
    const hh = here(ctx, w);
    const live = hh.level.features.filter(
      (f) => !hh.state.done.includes(featureKey(crawl.level, f)),
    );
    const vehicle = vehicleParked(crawl) ? live.find((f) => f.kind === 'vehicle') : undefined;
    const target = vehicle ?? live.find((f) => f.kind === 'foes');
    if (!target) break;
    if (cellKey(target.at) === cellKey(crawl.at)) {
      if (vehicle && liveAt(hh, crawl.at).includes(vehicle)) {
        if (takeVehicle(ctx, w, rng)) break;
      } else if (!stepToward(w, rng, hh.level.features[0]?.at ?? crawl.at)) break;
      continue;
    }
    if (!stepToward(w, rng, target.at)) break;
  }
  const won = w.hideouts[h.id]?.taken === true;
  const rides = w.stash.vehicles.reduce((n, v) => n + ridePrice(ctx, v), 0);
  return {
    won,
    lost: !won && !w.crawl,
    profit: purseWorth(ctx, w) + rides - before,
    fights,
    ride: w.stash.vehicles.length > 0,
  };
}

const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
console.log(`${RUNS} raids per depth and time of day, seed "${SEED}".\n`);
console.log(
  '| World | Depth | Level | Time | Won | Lost | Vehicle home | Fights | Profit a raid |',
);
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const [world, depth] of ['wastes', 'magic'].flatMap((x) =>
  [0, 1, 2].map((d) => [x, d] as const),
)) {
  const maps = ctx.content.maps.filter(
    (m) => m.depth === depth && ctx.content.magicMaps.includes(m.id) === (world === 'magic'),
  );
  const level = LEVELS[depth] as number;
  for (const night of [true, false]) {
    const out: Outcome[] = [];
    const camps = maps.flatMap((m) => m.hideouts.map((h) => ({ h, map: m.id })));
    for (let n = 0; n < RUNS; n++) {
      const c = camps[n % camps.length] as (typeof camps)[number];
      out.push(raid(c.h, c.map, level, night, n));
    }
    const sum = (f: (o: Outcome) => number) => out.reduce((a, o) => a + f(o), 0);
    console.log(
      `| ${world} | ${depth} | ${level} | ${night ? 'night' : 'day'} | ${pct(
        sum((o) => +o.won),
        RUNS,
      )} | ${pct(
        sum((o) => +o.lost),
        RUNS,
      )} | ${pct(
        sum((o) => +o.ride),
        RUNS,
      )} | ${(sum((o) => o.fights) / RUNS).toFixed(1)} | $${Math.round(sum((o) => o.profit) / RUNS)} |`,
    );
  }
}
