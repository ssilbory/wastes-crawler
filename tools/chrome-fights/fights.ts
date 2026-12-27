// The fights pnpm chrome:fights measures: starter crews on foot against every line of the game's own
// encounter tables that comes on foot, and its first bosses, the easy maps first.
import type { WastesEncounter, WastesMap, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import type { Battle } from '../../src/game/cwn/combat/types.ts';
import { battleOnFoot } from '../../src/game/cwn/combat/waves.ts';
import { beginCrawlFight } from '../../src/game/cwn/crawl/fight.ts';
import { bossFight, rungOf } from '../../src/game/cwn/crawl/ladder.ts';
import type { Crawl } from '../../src/game/cwn/crawl/levels.ts';
import { beginFight } from '../../src/game/cwn/wastes/begin-fight.ts';
import { foeName, rollGroup } from '../../src/game/cwn/wastes/groups.ts';
import { maxRoll, minRoll } from '../../src/rules/dice.ts';
import type { Rng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';
import { gameFor, type CrewKind, type CrewPlan } from './crews.ts';

/** Bosses fought with their guards, by the map their site is on. */
const BOSSES: Record<string, string> = {
  'city-edge': 'razor',
  'dead-suburbs': 'dogfather',
  'hollow-reach': 'spirit-caller',
};

/** The crew's level on a map of each depth, as in pnpm raids. */
const LEVELS = [1, 3, 5] as const;

export interface Fight {
  crew: 'plain' | 'magic';
  map: string;
  level: number;
  /** Everyone who comes for a full crew, a leader starred. */
  foes: string;
  /** The i-th of its fights. */
  begin: (rng: Rng, plan: CrewPlan, i: number) => Battle;
}

/** "2-5", or "1" for a fixed number. */
function howMany({ count }: Pick<WastesEncounter, 'count'>): string {
  if (typeof count === 'number') return String(count);
  const [least, most] = [Math.max(1, minRoll(count)), maxRoll(count)];
  return least === most ? String(most) : `${least}-${most}`;
}

const foesOf = (line: WastesMap['encounters'][number]): string =>
  [line, ...(line.followers ?? [])]
    .map((e) => `${howMany(e)} ${foeName(ctx, e)}${e === line && line.leads ? '*' : ''}`)
    .join(', ');

function boss(w: WastesWorld, rung: string, rng: Rng): Battle {
  const at = { x: 0, y: 0 };
  const fight = bossFight(ctx, rng, 0, { kind: 'boss', at, rung });
  const crawl: Partial<Crawl> = { site: rungOf(ctx, rung).site, level: 0, at, facing: 'n', fight };
  w.crawl = crawl as Crawl;
  return beginCrawlFight(ctx, w, rng);
}

/** A map's fights for one crew: each line on foot once, met close, and its boss. */
function fightsOn(map: WastesMap, magic: boolean): Fight[] {
  const setting = ctx.content.magicMaps.includes(map.id) ? 'magic' : 'wastes';
  const level = LEVELS[map.depth];
  if (level === undefined) throw new Error(`no level for ${map.name}`);
  const kind: CrewKind = { magic, setting, level };
  const fight = (foes: string, start: (w: WastesWorld, rng: Rng) => Battle): Fight => ({
    crew: magic ? 'magic' : 'plain',
    map: map.name,
    level,
    foes,
    begin: (rng, plan, i) => {
      const w = gameFor(kind, plan, i);
      w.map = map.id;
      const b = start(w, rng);
      if (!battleOnFoot(b)) throw new Error(`${foes} brought a vehicle`);
      return b;
    },
  });
  // A line that holds a captive repeats another's foes.
  const lines = new Map(
    map.encounters
      .map((e, entry) => ({ e, entry }))
      .filter(({ e }) => !e.ride && e.weight > 0 && (magic || !e.magic))
      .map((x) => [foesOf(x.e), x]),
  );
  const rung = BOSSES[map.id];
  return [
    ...[...lines].map(([foes, { e, entry }]) =>
      fight(foes, (w, rng) => {
        const group = rollGroup(ctx, w, e, w.crew.length, rng);
        w.encounter = { entry, ...group, hostile: true, scouted: false, caught: false };
        return beginFight(ctx, w, rng);
      }),
    ),
    ...(rung
      ? [
          fight(`${rungOf(ctx, rung).boss?.name ?? rung} and guards`, (w, rng) =>
            boss(w, rung, rng),
          ),
        ]
      : []),
  ];
}

/** The wastes with each crew, then the magical world with the crew that belongs there. */
export const FIGHTS: readonly Fight[] = [false, true].flatMap((magic) =>
  ctx.content.maps
    .filter((m) => magic || !ctx.content.magicMaps.includes(m.id))
    .flatMap((m) => fightsOn(m, magic)),
);
