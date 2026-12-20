// pnpm vehicle-raids: the starter crew drives the rig into each depth's camps, many seeds, at
// levels 1, 3, and 5; APC camps apart (Raider camps, vehicle raids).
//   pnpm vehicle-raids -- --runs 500 --seed vehicle-raids [--plain 2,2,2/2,2,2/2,2,3 --magic …]
//   [--vehicle apc=4,2,3/4,2,3] [--own]
import type { Drive, Hideout, Operator } from '../src/data/schemas/cwn/index.ts';
import { gainXp } from '../src/game/cwn/advance.ts';
import { autoResolve, toPartyTurn } from '../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../src/game/cwn/combat/driving.ts';
import { startBattle } from '../src/game/cwn/combat/round.ts';
import { recruitStarterCrew } from '../src/game/cwn/starter-crew.ts';
import { crewSide, guardSide } from '../src/game/cwn/wastes/party-side.ts';
import { drivePlan } from '../src/game/cwn/wastes/vehicle-raid.ts';
import { newWastesWorld } from '../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../src/rules/cwn/advancement.ts';
import { createRng } from '../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../src/ui/chrome/data.ts';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const RUNS = Number(arg('runs', '500'));
const SEED = arg('seed', 'vehicle-raids');
const LEVELS = [1, 3, 5];
const APC = 'apc';
// Trial numbers in place of the content's, for tuning: "aboard,size,every" a depth, "/" between;
// --vehicle model=plain/magic overrides a vehicle's camps.
const drive = (d: string): Drive => {
  const [aboard, waveSize, waveEvery] = d.split(',').map(Number);
  return { aboard, waveSize, waveEvery } as Drive;
};
const numbers = (world: 'plain' | 'magic'): Drive[] => {
  const given = arg(world, '');
  return given ? given.split('/').map(drive) : ctx.content.raids.drive[world];
};
const byVehicle = { ...ctx.content.raids.drive.byVehicle };
const [model, both] = arg('vehicle', '').split('=');
if (model && both) {
  const [plain = '', magic = ''] = both.split('/');
  byVehicle[model] = { plain: drive(plain), magic: drive(magic) };
}
ctx.content.raids.drive = { plain: numbers('plain'), magic: numbers('magic'), byVehicle };
// Only each depth's own level (1, 3, 5), for tuning.
const OWN = process.argv.includes('--own');

const crews = new Map<string, Operator[]>();
const crewAt = (level: number, magic: boolean): Operator[] => {
  const key = `${level}-${magic}`;
  const cached = crews.get(key);
  if (cached) return cached;
  const { roster } = recruitStarterCrew(ctx.data, ctx.rules, starterCrew, [], magic);
  const rng = createRng(`${SEED}-crew-${level}-${magic}`);
  const crew = roster.map((o) => gainXp(ctx.data, ctx.rules, o, FAST_XP[level - 1] ?? 0, rng));
  crews.set(key, crew);
  return crew;
};

type Outcome = 'won' | 'lost' | 'fled' | 'stalled';

/** One drive into the camp: the rig and the crew against every defender, fought to the end. */
function raid(h: Hideout, mapId: string, level: number, n: number): Outcome {
  const rng = createRng(`${SEED}-${h.id}-${level}-${n}`);
  const magic = ctx.content.magicMaps.includes(mapId);
  const w = newWastesWorld(
    ctx,
    structuredClone(crewAt(level, magic)),
    rng,
    magic,
    magic ? 'magic' : 'wastes',
  );
  w.map = mapId;
  w.stash.bullets = 400;
  const b = startBattle(
    rng,
    [...crewSide(ctx, w, 'close', true), ...guardSide(ctx, w, 'close', true)],
    undefined,
    undefined,
    drivePlan(ctx, h, h.defenders),
  );
  b.access = { ...w.access };
  toPartyTurn(b, rng);
  autoResolve(b, rng);
  // With the camp's vehicle wrecked and defenders left on foot, the crew fights on.
  if (roadExit(b)) {
    answerRoadExit(b, false);
    autoResolve(b, rng);
  }
  if (b.winner === null) return 'stalled';
  if (b.escaped) return 'fled';
  return b.winner === 'party' ? 'won' : 'lost';
}

const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
const told = (ds: Drive[]) => ds.map((d) => `${d.aboard},${d.waveSize},${d.waveEvery}`).join('/');
const { plain, magic } = ctx.content.raids.drive;
const vehicles = Object.entries(byVehicle)
  .map(([m, v]) => `, ${m} ${told([v.plain])} plain and ${told([v.magic])} magic`)
  .join('');
console.log(
  `${RUNS} vehicle raids per row, seed "${SEED}"; aboard,size,every by depth: plain ${told(plain)}, magic ${told(magic)}${vehicles}.\n`,
);
console.log('| World | Depth | Camps | Level | Won | Lost | Fled | Stalled |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const world of ['wastes', 'magic'] as const) {
  // Each depth's camps, the APC camps after the deepest on their own.
  const rows: [number, boolean][] = [
    [0, false],
    [1, false],
    [2, false],
    [2, true],
  ];
  for (const [depth, apc] of rows) {
    const camps = ctx.content.maps
      .filter(
        (m) => m.depth === depth && ctx.content.magicMaps.includes(m.id) === (world === 'magic'),
      )
      .flatMap((m) => m.hideouts.map((h) => ({ h, map: m.id })))
      .filter(({ h }) => (h.vehicle === APC) === apc);
    if (camps.length === 0) continue;
    for (const level of OWN ? [LEVELS[depth] as number] : LEVELS) {
      const tally: Record<Outcome, number> = { won: 0, lost: 0, fled: 0, stalled: 0 };
      for (let n = 0; n < RUNS; n++) {
        const c = camps[n % camps.length] as (typeof camps)[number];
        tally[raid(c.h, c.map, level, n)] += 1;
      }
      const name = camps.map(({ h }) => `${h.id} (${h.vehicle})`).join(', ');
      console.log(
        `| ${world} | ${depth} | ${name} | ${level} | ${pct(tally.won, RUNS)} | ${pct(
          tally.lost,
          RUNS,
        )} | ${pct(tally.fled, RUNS)} | ${pct(tally.stalled, RUNS)} |`,
      );
    }
  }
}
