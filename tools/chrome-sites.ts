// pnpm chrome:sites: a bot takes a fresh starter crew through each crawl site of Chrome Wastes, many
// seeds, by the game's own rules and on auto-resolve, until every placed fight and sentry gun is
// beaten and every cache and safe it can reach is open. It knows each level's layout.
//
// In one go, the crew keeps on until it's done or lost. Careful, it casts what healing it has,
// leaves once it's badly hurt, rests at the rig, and comes back (chrome-sites/rest.ts). Both play
// the same seeds. Bosses are left alone without --boss. --size sends out crews of that many instead
// of everyone, and --only picks sites whose crew, map, and name match a pattern ("magic.*Silo").
//
//   pnpm chrome:sites -- --runs 100 --seed sites --only Silo --size 4 --boss --mode careful
import { arg, flag, row } from './args.ts';
import { play } from './chrome-sites/run.ts';
import { VISITS } from './chrome-sites/sites.ts';
import { cellsOf, HEADS } from './chrome-sites/tally.ts';

const RUNS = Number(arg('runs', '100'));
const SEED = arg('seed', 'sites');
const SIZE = arg('size', '');
const ONLY = new RegExp(arg('only', ''));
const BOSS = flag('boss');
const MODE = arg('mode', 'both');
const MODES = ['one go', 'careful'].filter((m) => MODE === 'both' || m.startsWith(MODE));
if (MODES.length === 0) throw new Error('--mode is one, careful, or both');
const plan = { size: SIZE ? Number(SIZE) : null, rolls: Number(arg('rolls', '20')) };

console.log(
  `${RUNS} runs a row, seed "${SEED}", ${SIZE ? `crews of ${SIZE}` : 'full crews'}, ` +
    `${BOSS ? 'bosses too' : 'no bosses'}.\n`,
);
const head = ['Crew', 'Map', 'Level', 'Site', 'Mode', ...HEADS];
row(head);
row(head.map(() => '---'));
for (const v of VISITS.filter((x) => ONLY.test(`${x.crew} ${x.map.name} ${x.site.name}`)))
  for (const mode of MODES) {
    const settings = { plan, seed: SEED, boss: BOSS, careful: mode === 'careful' };
    const runs = Array.from({ length: RUNS }, (_, i) => play(v, settings, i));
    row([v.crew, v.map.name, v.kind.level, v.site.name, mode, ...cellsOf(runs)]);
  }
