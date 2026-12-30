// pnpm vehicle-raids: the starter crew drives the rig into each raider camp, many seeds, at its
// depth's level: 1, 3, or 5 (Raider camps, vehicle raids).
//   pnpm vehicle-raids -- --runs 500 --seed vehicle-raids [--camps chrome-jackals-camp,…]
//   [--levels] [--drive 2,2,2/2,2,3,8]
//   [--drop living-quarters,…] [--fit armor-plating,…] [--guns rifle,…] [--cars car,car:3:rifle]
// --drop and --fit change the stock rig's fittings, --guns replaces its guns, and --cars brings kept
// vehicles, each with how many of the crew aboard and its guns.
import type { Drive, Hideout, Operator } from '../src/data/schemas/cwn/index.ts';
import { gainXp } from '../src/game/cwn/advance.ts';
import { autoResolve, toPartyTurn } from '../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../src/game/cwn/combat/driving.ts';
import { startBattle } from '../src/game/cwn/combat/round.ts';
import { recruitStarterCrew } from '../src/game/cwn/starter-crew.ts';
import { comingOut, driveOf } from '../src/game/cwn/wastes/hideouts.ts';
import { crewSide, guardSide } from '../src/game/cwn/wastes/party-side.ts';
import { drivePlan } from '../src/game/cwn/wastes/vehicle-raid.ts';
import { newWastesWorld } from '../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../src/rules/cwn/advancement.ts';
import { createRng } from '../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../src/ui/chrome/data.ts';
import { arg, flag } from './args.ts';
import { LEVELS } from './chrome-fights/crews.ts';
import { readyVehicles, vehiclePlan } from './raid-vehicles.ts';

const RUNS = Number(arg('runs', '500'));
const SEED = arg('seed', 'vehicle-raids');
/** Only these camps, by id. */
const CAMPS = arg('camps', '').split(',').filter(Boolean);
/** Every level, not only the depth's own. */
const ALL_LEVELS = flag('levels');
/** Trial numbers in place of the content's, for tuning: "aboard,size,every" and how many come out, "/" between. */
const TRIALS = arg('drive', '')
  .split('/')
  .filter(Boolean)
  .map((d): Drive => {
    const [aboard, waveSize, waveEvery, out] = d.split(',').map(Number);
    return { aboard, waveSize, waveEvery, ...(out && { out }) } as Drive;
  });

/** What the crew drives in place of the stock rig alone. */
const PLAN = vehiclePlan({
  drop: arg('drop', ''),
  fit: arg('fit', ''),
  guns: flag('guns') ? arg('guns', '') : null,
  cars: arg('cars', ''),
});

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

/** One drive into the camp: the rig and the crew against those who come out, to the end. */
function raid(
  h: Hideout,
  mapId: string,
  level: number,
  n: number,
): { outcome: Outcome; rounds: number; whole: boolean } {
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
  readyVehicles(ctx, w, PLAN);
  const b = startBattle(
    rng,
    [...crewSide(ctx, w, 'close', true), ...guardSide(ctx, w, 'close', true)],
    undefined,
    undefined,
    drivePlan(ctx, h, comingOut(ctx, w, h)),
  );
  b.access = { ...w.access };
  toPartyTurn(b, rng);
  autoResolve(b, rng);
  // With the camp's vehicle wrecked and defenders left on foot, the crew fights on.
  while (roadExit(b)) {
    answerRoadExit(b, false);
    autoResolve(b, rng);
  }
  const outcome =
    b.winner === null ? 'stalled' : b.escaped ? 'fled' : b.winner === 'party' ? 'won' : 'lost';
  const whole = b.combatants.some(
    (c) => c.side === 'enemy' && c.kind === 'vehicle' && c.status === 'up',
  );
  return { outcome, rounds: b.round, whole };
}

const median = (ns: number[]): number => {
  const sorted = [...ns].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
};
const pct = (n: number, of: number) => (of === 0 ? '-' : `${((100 * n) / of).toFixed(1)}%`);
const told = (d: Drive) => `${d.aboard},${d.waveSize},${d.waveEvery}`;

console.log(`${RUNS} vehicle raids per row, seed "${SEED}".\n`);
const columns = [
  'Depth',
  'Camp',
  'Vehicle',
  'Defenders',
  'Come out',
  'Aboard,size,every',
  'Level',
  'Won',
  'Lost',
  'Fled',
  'Stalled',
  'Median rounds',
  'Wins with its vehicle left',
];
console.log(`| ${columns.join(' | ')} |`);
console.log(`|${' --- |'.repeat(columns.length)}`);
for (const map of ctx.content.maps) {
  const world = ctx.content.magicMaps.includes(map.id) ? 'magic' : 'plain';
  const levels = ALL_LEVELS ? LEVELS : [LEVELS[map.depth] as number];
  for (const camp of map.hideouts.filter((h) => CAMPS.length === 0 || CAMPS.includes(h.id))) {
    const own = driveOf(ctx, camp);
    for (const drive of TRIALS.length > 0 ? TRIALS : [own])
      for (const level of levels) {
        const h = { ...camp, drive };
        const raids = Array.from({ length: RUNS }, (_, n) => raid(h, map.id, level, n));
        const share = (o: Outcome) => pct(raids.filter((r) => r.outcome === o).length, RUNS);
        const won = raids.filter((r) => r.outcome === 'won');
        const cells = [
          `${world} ${map.depth}`,
          h.id,
          h.vehicle,
          h.defenders,
          Math.min(drive.out ?? Infinity, h.defenders),
          told(drive),
          level,
          share('won'),
          share('lost'),
          share('fled'),
          share('stalled'),
          median(raids.map((r) => r.rounds)),
          pct(won.filter((r) => r.whole).length, won.length),
        ];
        console.log(`| ${cells.join(' | ')} |`);
      }
  }
}
