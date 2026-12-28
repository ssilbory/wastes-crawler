// pnpm chrome:fights: Chrome Wastes fights on foot, with the starter crews against foes from the
// game's own tables, played three ways: on auto-resolve, with everyone making the same plain attack
// every turn, and by a player who thinks a little (chrome-fights/think.ts). It reports the crew's
// win rate, the rounds, and the operators a fight leaves down (dying, stabilized, or knocked out)
// and dead. All play the same seeds.
//
// Each fight takes turns with crews whose hit points are rolled afresh, and --size sends out crews
// of that many instead of everyone. --only plays the fights whose foes match a pattern, and
// --covered gives cover to the foes fight-grounds.json keeps in the open.
//
//   pnpm chrome:fights -- --runs 200 --rolls 20 --size 4 --seed fights --only Dogfather --covered
import { wastesCtx } from '../src/ui/chrome/data.ts';
import { FIGHTS } from './chrome-fights/fights.ts';
import { autoPlayer, measure, sameAttack, type Player, type Tally } from './chrome-fights/play.ts';
import { thinker } from './chrome-fights/think.ts';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const RUNS = Number(arg('runs', '200'));
const SEED = arg('seed', 'fights');
const SIZE = arg('size', '');
const PLAN = { size: SIZE ? Number(SIZE) : null, rolls: Number(arg('rolls', '20')) };
const ONLY = new RegExp(arg('only', ''));
const COVERED = process.argv.includes('--covered');
if (COVERED)
  Object.assign(wastesCtx.rules.grounds.openFoes, { npcs: [], creatures: [], rungs: [] });

const PLAYERS: readonly [string, Player][] = [
  ['auto', autoPlayer],
  ['same', sameAttack],
  ['thinks', thinker],
];
const SHOWN: readonly [string, (t: Tally) => string][] = [
  ['Won', (t) => `${Math.round(100 * t.won)}%`],
  ['Rounds', (t) => t.rounds.toFixed(1)],
  ['Down', (t) => t.down.toFixed(1)],
  ['Dead', (t) => t.dead.toFixed(1)],
];
const row = (xs: readonly (string | number)[]) => console.log(`| ${xs.join(' | ')} |`);
const cells = (tallies: readonly Tally[]) =>
  SHOWN.flatMap(([, text]) => tallies.map((t) => text(t)));

console.log(
  `${RUNS} fights each, seed "${SEED}"${COVERED ? ', with every foe in cover' : ''}; auto-resolve, ` +
    'the same attack every turn, then a player who thinks.\n',
);
const head = SHOWN.flatMap(([name]) => PLAYERS.map(([who]) => `${name}, ${who}`));
row(['Crew', 'Map', 'Level', 'Foes', ...head]);
row(Array<string>(4 + head.length).fill('---'));
const all: Tally[][] = [];
for (const f of FIGHTS.filter((x) => ONLY.test(x.foes))) {
  const tallies = PLAYERS.map(([, player]) => measure(f, player, RUNS, SEED, PLAN));
  all.push(tallies);
  row([f.crew, f.map, f.level, f.foes, ...cells(tallies)]);
}
const mean = (player: number): Tally => {
  const over = (k: keyof Tally) =>
    all.reduce((s, x) => s + (x[player] as Tally)[k], 0) / all.length;
  return { won: over('won'), rounds: over('rounds'), down: over('down'), dead: over('dead') };
};
row(['all', '', '', 'mean', ...cells(PLAYERS.map((_, i) => mean(i)))]);
