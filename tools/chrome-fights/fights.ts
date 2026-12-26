// The fights pnpm chrome:fights measures: starter crews on foot against foes from the game's own
// encounter tables and boss ladders, the easy maps first.
import type { WastesEncounter, WastesMap, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { gainXp } from '../../src/game/cwn/advance.ts';
import type { Battle } from '../../src/game/cwn/combat/types.ts';
import { battleOnFoot } from '../../src/game/cwn/combat/waves.ts';
import { beginCrawlFight } from '../../src/game/cwn/crawl/fight.ts';
import { bossFight, rungOf } from '../../src/game/cwn/crawl/ladder.ts';
import type { Crawl } from '../../src/game/cwn/crawl/levels.ts';
import { recruitStarterCrew } from '../../src/game/cwn/starter-crew.ts';
import { beginFight } from '../../src/game/cwn/wastes/begin-fight.ts';
import { foeName, groupSize } from '../../src/game/cwn/wastes/meetings.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../../src/rules/cwn/advancement.ts';
import { maxRoll, minRoll } from '../../src/rules/dice.ts';
import { createRng, type Rng } from '../../src/rules/rng.ts';
import { starterCrew, wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

/** A line of a map's table ("kind:id"), met close, or far if scouted; or a rung's boss and guards. */
type Pick = { map: string; foe: string; scouted?: true } | { map: string; rung: string };

const WASTES: readonly Pick[] = [
  { map: 'city-edge', foe: 'npc:vicious-guard-dog' },
  { map: 'city-edge', foe: 'machine:feral-roach' },
  { map: 'city-edge', foe: 'npc:gang-member' },
  { map: 'city-edge', foe: 'npc:gang-member', scouted: true },
  { map: 'city-edge', rung: 'razor' },
  { map: 'dead-suburbs', foe: 'npc:basic-corp-guard-or-city-cop' },
  { map: 'dead-suburbs', foe: 'npc:veteran-gang-bruiser' },
  { map: 'dead-suburbs', foe: 'npc:veteran-gang-gunman' },
  { map: 'dead-suburbs', foe: 'npc:veteran-gang-gunman', scouted: true },
  { map: 'dead-suburbs', rung: 'dogfather' },
  { map: 'deep-wastes', foe: 'npc:veteran-gang-gunman' },
  { map: 'deep-wastes', foe: 'npc:breaching-team-member' },
  { map: 'deep-wastes', foe: 'npc:experimental-bioweapon' },
];
const MAGIC: readonly Pick[] = [
  { map: 'blight-edge', foe: 'creature:cannibal-zombie' },
  { map: 'blight-edge', foe: 'creature:orc-raider' },
  { map: 'blight-edge', foe: 'creature:petty-mage' },
  { map: 'hollow-reach', foe: 'creature:orc-warrior' },
  { map: 'hollow-reach', foe: 'creature:vr-trooper' },
  { map: 'hollow-reach', foe: 'creature:troll' },
  { map: 'hollow-reach', rung: 'spirit-caller' },
  { map: 'dragon-wastes', foe: 'creature:orc-veteran' },
  { map: 'dragon-wastes', foe: 'creature:troll-brute' },
  { map: 'dragon-wastes', foe: 'creature:drake' },
];

/** The crew's level on a map of each depth, as in pnpm raids. */
const LEVELS = [1, 3, 5] as const;

export interface Fight {
  crew: 'plain' | 'magic';
  map: string;
  level: number;
  foes: string;
  begin: (rng: Rng) => Battle;
}

/** A new game with the starter crew at a level, their skill points and new picks unspent. */
function world(magic: boolean, setting: 'wastes' | 'magic', level: number): WastesWorld {
  const rng = createRng(`chrome-fights-${magic}-${setting}-${level}`);
  const { roster } = recruitStarterCrew(ctx.data, ctx.rules, starterCrew, [], magic);
  const crew = roster.map((o) => gainXp(ctx.data, ctx.rules, o, FAST_XP[level - 1] ?? 0, rng));
  return newWastesWorld(ctx, crew, rng, magic, setting);
}

const found = <T>(x: T | undefined, what: string): T => {
  if (x === undefined) throw new Error(`no ${what}`);
  return x;
};

const lineOf = (map: WastesMap, foe: string): WastesEncounter =>
  found(
    map.encounters.find((e) => `${e.kind}:${e.id}` === foe && !e.ride),
    foe,
  );

/** "2-5", or "1" for a fixed number. */
function howMany({ count }: WastesEncounter): string {
  if (typeof count === 'number') return String(count);
  const [least, most] = [Math.max(1, minRoll(count)), maxRoll(count)];
  return least === most ? String(most) : `${least}-${most}`;
}

function meeting(w: WastesWorld, map: WastesMap, foe: string, scouted: boolean, rng: Rng): Battle {
  const line = lineOf(map, foe);
  const entry = map.encounters.indexOf(line);
  w.encounter = { entry, count: groupSize(rng, line), hostile: true, scouted, caught: false };
  return beginFight(ctx, w, rng);
}

function boss(w: WastesWorld, rung: string, rng: Rng): Battle {
  const at = { x: 0, y: 0 };
  const fight = bossFight(ctx, rng, 0, { kind: 'boss', at, rung });
  const crawl: Partial<Crawl> = { site: rungOf(ctx, rung).site, level: 0, at, facing: 'n', fight };
  w.crawl = crawl as Crawl;
  return beginCrawlFight(ctx, w, rng);
}

function fight(magic: boolean, setting: 'wastes' | 'magic', pick: Pick): Fight {
  const map = found(
    ctx.content.maps.find((m) => m.id === pick.map),
    pick.map,
  );
  const level = found<number>(LEVELS[map.depth], `level for ${map.name}`);
  const start = world(magic, setting, level);
  start.map = map.id;
  const scouted = 'scouted' in pick;
  const foes = () => {
    if ('rung' in pick) return `${rungOf(ctx, pick.rung).boss?.name ?? pick.rung} and guards`;
    const line = lineOf(map, pick.foe);
    return `${howMany(line)} ${foeName(ctx, line)}${scouted ? ', from far' : ''}`;
  };
  return {
    crew: magic ? 'magic' : 'plain',
    map: map.name,
    level,
    foes: foes(),
    begin: (rng) => {
      const w = structuredClone(start);
      const b = 'rung' in pick ? boss(w, pick.rung, rng) : meeting(w, map, pick.foe, scouted, rng);
      if (!battleOnFoot(b)) throw new Error(`${pick.map} brought a vehicle`);
      return b;
    },
  };
}

/** The wastes with each crew, then the magical world with the crew that belongs there. */
export const FIGHTS: readonly Fight[] = [
  ...WASTES.map((p) => fight(false, 'wastes', p)),
  ...WASTES.map((p) => fight(true, 'wastes', p)),
  ...MAGIC.map((p) => fight(true, 'magic', p)),
];
