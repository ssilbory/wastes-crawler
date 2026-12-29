// The columns pnpm chrome:sites prints for a site's runs.
import type { FightKind, Report } from './run.ts';

type Runs = readonly Report[];

function fixed(xs: readonly number[], digits: number): string {
  return xs.length === 0 ? '-' : (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(digits);
}
function share(xs: readonly boolean[]): string {
  const of = fixed(
    xs.map((x) => (x ? 100 : 0)),
    0,
  );
  return of === '-' ? of : `${of}%`;
}
const each = (rs: Runs, value: (r: Report) => number, digits: number): string =>
  fixed(rs.map(value), digits);

const ending = (end: Report['end']) => (rs: Runs) => share(rs.map((r) => r.end === end));
const met = (kind: FightKind) => (rs: Runs) =>
  each(rs, (r) => r.fights.filter((f) => f.kind === kind).length, 1);
const rounds = (kind: FightKind) => (rs: Runs) =>
  fixed(
    rs.flatMap((r) => r.fights.filter((f) => f.kind === kind).map((f) => f.rounds)),
    1,
  );
const only = (rs: Runs, end: Report['end']): Runs => rs.filter((r) => r.end === end);

const COLUMNS: readonly [string, (rs: Runs) => string][] = [
  ['Finished', ending('finished')],
  ['Lost', ending('lost')],
  ['Gave up', ending('gave up')],
  ['Killed', (rs) => each(rs, (r) => r.killed, 1)],
  ['Killed, finished', (rs) => each(only(rs, 'finished'), (r) => r.killed, 1)],
  ['Turned', (rs) => each(rs, (r) => r.turned, 2)],
  ['Placed', met('placed')],
  ['Wandering', met('wandering')],
  ['Sentry', met('sentry')],
  ['Boss', met('boss')],
  ['Rounds', (rs) => fixed(rs.map((r) => r.fights.map((f) => f.rounds)).flat(), 1)],
  ['Rounds, placed', rounds('placed')],
  ['Rounds, wandering', rounds('wandering')],
  ['Fights won', (rs) => share(rs.map((r) => r.fights.map((f) => f.won)).flat())],
  ['HP % left, finished', (rs) => each(only(rs, 'finished'), (r) => 100 * r.health, 0)],
  ['Minutes', (rs) => each(rs, (r) => r.minutes, 0)],
  ['On locks', (rs) => each(rs, (r) => r.lockMinutes, 0)],
  ['Bullets', (rs) => each(rs, (r) => r.bullets, 0)],
  ['Out of bullets', (rs) => share(rs.map((r) => r.dry))],
  ['Loot $', (rs) => each(rs, (r) => r.dollars, 0)],
  ['Magic loot $', (rs) => each(rs, (r) => r.magic, 0)],
  ['Loot $, finished', (rs) => each(only(rs, 'finished'), (r) => r.dollars, 0)],
  ['From foes $, finished', (rs) => each(only(rs, 'finished'), (r) => r.foeDollars, 0)],
  ['Magic loot $, finished', (rs) => each(only(rs, 'finished'), (r) => r.magic, 0)],
  ['Components', (rs) => each(rs, (r) => r.components, 1)],
  ['Days', (rs) => each(rs, (r) => r.days, 1)],
  ['Cut off', (rs) => share(rs.map((r) => r.cutOff))],
];

export const HEADS = COLUMNS.map(([name]) => name);
export const cellsOf = (rs: Runs): string[] => COLUMNS.map(([, text]) => text(rs));
