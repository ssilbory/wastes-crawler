// pnpm chrome:fights: Chrome Wastes fights on foot, with the starter crews against foes from the
// game's own tables, played two ways: on auto-resolve, and with everyone making the same plain
// attack every turn. It reports the crew's win rate, the rounds, and the operators a fight leaves
// down (dying, stabilized, or knocked out) and dead. Both play the same seeds.
//
// Each fight takes turns with crews whose hit points are rolled afresh, and --size sends out crews
// of that many instead of everyone.
//
//   pnpm chrome:fights -- --runs 300 --rolls 20 --size 4 --seed fights
import { FIGHTS } from './chrome-fights/fights.ts';
import { autoPlayer, measure, sameAttack, type Tally } from './chrome-fights/play.ts';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const RUNS = Number(arg('runs', '300'));
const SEED = arg('seed', 'fights');
const SIZE = arg('size', '');
const PLAN = { size: SIZE ? Number(SIZE) : null, rolls: Number(arg('rolls', '20')) };

const pct = (n: number) => `${Math.round(100 * n)}%`;
const cells = (auto: Tally, same: Tally) => [
  pct(auto.won),
  pct(same.won),
  ...(['rounds', 'down', 'dead'] as const).flatMap((k) => [auto[k].toFixed(1), same[k].toFixed(1)]),
];
const row = (xs: readonly (string | number)[]) => console.log(`| ${xs.join(' | ')} |`);

console.log(
  `${RUNS} fights each, seed "${SEED}"; auto-resolve, then the same attack every turn.\n`,
);
const head = ['Won', 'Rounds', 'Down', 'Dead'].flatMap((h) => [`${h}, auto`, `${h}, same`]);
row(['Crew', 'Map', 'Level', 'Foes', ...head]);
row(Array<string>(4 + head.length).fill('---'));
const all: { auto: Tally; same: Tally }[] = [];
for (const f of FIGHTS) {
  const auto = measure(f, autoPlayer, RUNS, SEED, PLAN);
  const same = measure(f, sameAttack, RUNS, SEED, PLAN);
  all.push({ auto, same });
  row([f.crew, f.map, f.level, f.foes, ...cells(auto, same)]);
}
const mean = (of: (x: (typeof all)[number]) => Tally): Tally => {
  const over = (k: keyof Tally) => all.reduce((s, x) => s + of(x)[k], 0) / all.length;
  return { won: over('won'), rounds: over('rounds'), down: over('down'), dead: over('dead') };
};
row([
  'all',
  '',
  '',
  'mean',
  ...cells(
    mean((x) => x.auto),
    mean((x) => x.same),
  ),
]);
