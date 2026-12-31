// pnpm vehicle-raids: the starter crew drives the rig into each raider camp, many seeds, at its
// depth's level: 1, 3, or 5 (Raider camps, vehicle raids).
//   pnpm vehicle-raids -- --runs 500 --seed vehicle-raids [--camps chrome-jackals-camp,…]
//   [--levels] [--drive 2,2,2/2,2,3,8/2,2,3,8,2] [--compare]
//   [--drop living-quarters,…] [--fit armor-plating,…] [--guns rifle,…] [--cars car,car:3:rifle]
// --drop and --fit change the stock rig's fittings, --guns replaces its guns, and --cars brings kept
// vehicles, each with how many of the crew aboard and its guns. --compare sets the stock rig, Armor
// Plating, Extra Durability, and both side by side, in place of --drop, --fit, and --guns.
import type { Drive, Hideout, Operator, WastesMap } from '../src/data/schemas/cwn/index.ts';
import { gainXp } from '../src/game/cwn/advance.ts';
import { autoResolve, toPartyTurn } from '../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../src/game/cwn/combat/driving.ts';
import { startBattle } from '../src/game/cwn/combat/round.ts';
import { recruitStarterCrew } from '../src/game/cwn/starter-crew.ts';
import { comingOut, driveOf } from '../src/game/cwn/wastes/hideouts.ts';
import { crewSide, guardSide } from '../src/game/cwn/wastes/party-side.ts';
import { fallenFoes } from '../src/game/cwn/wastes/spoils.ts';
import { drivePlan } from '../src/game/cwn/wastes/vehicle-raid.ts';
import { newWastesWorld } from '../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../src/rules/cwn/advancement.ts';
import { maxRoll, minRoll } from '../src/rules/dice.ts';
import { createRng } from '../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../src/ui/chrome/data.ts';
import { arg, flag, row } from './args.ts';
import { LEVELS } from './chrome-fights/crews.ts';
import { readyVehicles, RIGS, vehiclePlan, type VehiclePlan } from './raid-vehicles.ts';

const RUNS = Number(arg('runs', '500'));
const SEED = arg('seed', 'vehicle-raids');
/** Only these camps, by id. */
const CAMPS = arg('camps', '').split(',').filter(Boolean);
/** Every level, not only the depth's own. */
const ALL_LEVELS = flag('levels');
const RIFLE = 'anti-materiel-rifle';
/**
 * Trial numbers in place of the content's, for tuning, "/" between: "aboard,size,every", then how
 * many come out (empty for all), then how many carry rifles.
 */
const TRIALS = arg('drive', '')
  .split('/')
  .filter(Boolean)
  .map((d): Drive => {
    const [aboard, waveSize, waveEvery, out, count] = d.split(',').map(Number);
    return {
      aboard,
      waveSize,
      waveEvery,
      ...(out && { out }),
      ...(count && { heavy: { weapon: RIFLE, count } }),
    } as Drive;
  });

/** Kept vehicles beside the rig. */
const CARS = arg('cars', '');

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
interface Raid {
  outcome: Outcome;
  rounds: number;
  /** The camp's vehicle still ran. */
  whole: boolean;
  /** Defenders down or dead, and the bullets they average, which only a win picks up. */
  beaten: number;
  bullets: number;
}

/** One drive into the camp: the crew's vehicles and the crew against those who come out, to the end. */
function raid(h: Hideout, mapId: string, level: number, n: number, plan: VehiclePlan): Raid {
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
  readyVehicles(ctx, w, plan);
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
  const beaten = fallenFoes(b).length;
  // A road victory leaves at least one share (spoils.ts).
  const shares = outcome === 'won' ? Math.max(1, beaten) : 0;
  const each = h.foes.bullets ? (minRoll(h.foes.bullets) + maxRoll(h.foes.bullets)) / 2 : 0;
  return { outcome, rounds: b.round, whole, beaten, bullets: shares * each };
}

const median = (ns: number[]): number => {
  const sorted = [...ns].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
};
const mean = (ns: number[]): number => ns.reduce((n, x) => n + x, 0) / ns.length;
const pct = (n: number, of: number) => (of === 0 ? '-' : `${((100 * n) / of).toFixed(1)}%`);
const told = (d: Drive) =>
  [d.aboard, d.waveSize, d.waveEvery, d.out ?? '', d.heavy?.count ?? 0].join(',');

interface Row {
  map: WastesMap;
  h: Hideout;
  drive: Drive;
  level: number;
}

const rows: Row[] = ctx.content.maps.flatMap((map) => {
  const levels = ALL_LEVELS ? LEVELS : [LEVELS[map.depth] as number];
  return map.hideouts
    .filter((h) => CAMPS.length === 0 || CAMPS.includes(h.id))
    .flatMap((camp) =>
      (TRIALS.length > 0 ? TRIALS : [driveOf(ctx, camp)]).flatMap((drive) =>
        levels.map((level) => ({ map, h: { ...camp, drive }, drive, level })),
      ),
    );
});
const raidsOf = ({ map, h, level }: Row, plan: VehiclePlan): Raid[] =>
  Array.from({ length: RUNS }, (_, n) => raid(h, map.id, level, n, plan));
const comeOut = ({ h, drive }: Row) => Math.min(drive.out ?? Infinity, h.defenders);

/** One rig, in full. */
function oneRig(): void {
  const plan = vehiclePlan({
    drop: arg('drop', ''),
    fit: arg('fit', ''),
    guns: flag('guns') ? arg('guns', '') : null,
    cars: CARS,
  });
  row([
    'Depth',
    'Camp',
    'Vehicle',
    'Defenders',
    'Come out',
    'Rifles',
    'Aboard,size,every,out,rifles',
    'Level',
    'Won',
    'Lost',
    'Fled',
    'Stalled',
    'Median rounds',
    'Wins with its vehicle left',
    'Beaten a raid',
    'Bullets a raid',
  ]);
  console.log(`|${' --- |'.repeat(16)}`);
  for (const r of rows) {
    const raids = raidsOf(r, plan);
    const share = (o: Outcome) => pct(raids.filter((x) => x.outcome === o).length, RUNS);
    const won = raids.filter((x) => x.outcome === 'won');
    row([
      `${ctx.content.magicMaps.includes(r.map.id) ? 'magic' : 'plain'} ${r.map.depth}`,
      r.h.id,
      r.h.vehicle,
      r.h.defenders,
      comeOut(r),
      r.drive.heavy?.count ?? 0,
      told(r.drive),
      r.level,
      share('won'),
      share('lost'),
      share('fled'),
      share('stalled'),
      median(raids.map((x) => x.rounds)),
      pct(won.filter((x) => x.whole).length, won.length),
      mean(raids.map((x) => x.beaten)).toFixed(1),
      mean(raids.map((x) => x.bullets)).toFixed(1),
    ]);
  }
}

/** Every rig of --compare side by side, with averages over the camps with rifles, by level. */
function compare(): void {
  const plans = RIGS.map((rig) => vehiclePlan({ ...rig, guns: null, cars: CARS }));
  row([
    'Camp',
    'Aboard,size,every,out,rifles',
    'Level',
    ...RIGS.map((rig) => rig.name),
    'Median rounds',
  ]);
  console.log(`|${' --- |'.repeat(4 + RIGS.length)}`);
  const measured = rows.map((r) => {
    const raids = plans.map((plan) => raidsOf(r, plan));
    const won = raids.map((xs) => xs.filter((x) => x.outcome === 'won').length);
    const rounds = raids.map((xs) => median(xs.map((x) => x.rounds)));
    row([r.h.id, told(r.drive), r.level, ...won.map((n) => pct(n, RUNS)), rounds.join(' / ')]);
    return { ...r, won, rounds };
  });
  for (const level of LEVELS) {
    // Trial numbers average whatever they arm; the Jackals, with no rifles, stay easy.
    const armed = measured.filter((r) => r.level === level && r.drive.heavy);
    if (armed.length === 0) continue;
    const of = (n: number, key: 'won' | 'rounds') => mean(armed.map((r) => r[key][n] as number));
    row([
      `Average of ${armed.length} with rifles`,
      '',
      level,
      ...RIGS.map((_, n) => pct(of(n, 'won'), RUNS)),
      RIGS.map((_, n) => of(n, 'rounds').toFixed(1)).join(' / '),
    ]);
  }
}

console.log(`${RUNS} vehicle raids per row, seed "${SEED}".\n`);
if (flag('compare')) compare();
else oneRig();
