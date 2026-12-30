// How a wastes encounter looks before the crew meets it, by the fantasy's method (trial fights,
// src/game/world/difficulty.ts): the crew as it stands fights it many times on auto-resolve. Each
// trial runs on its own copy of the parts of the world a fight reads, and a stream seeded from
// them, never the world or its RNG. The trials run a slice at a time, so the page can paint between.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { createRng } from '../../../rules/rng.ts';
import { autoResolve, toPartyTurn } from '../combat/ai.ts';
import { answerRoadExit, roadExit } from '../combat/driving.ts';
import type { Status } from '../combat/types.ts';
import { beginFight } from './begin-fight.ts';
import { encounterLine } from './meetings.ts';
import { groupRides } from './party-side.ts';
import type { WastesContext } from './world.ts';

/** On foot or from the rig, when the encounter panel offers both; else its one fight. */
export type FightWay = 'foot' | 'rig' | 'only';

export interface Trial {
  way: FightWay;
  winRate: number;
  /** The share of trials in which one of the crew ends mortally wounded, stabilized, down, or dead. */
  downRate: number;
  /** Whether a trial wrecked the foes' last vehicle and fought on, where the player may drive away. */
  foughtOn: boolean;
}

const DOWN: ReadonlySet<Status> = new Set(['mortal', 'stable', 'down', 'dead']);

/** The parts of the world a fight reads: beginFight, the crew it lines up, and the foes' table. */
export const FIGHT_FIELDS = [
  'access',
  'away',
  'crew',
  'effort',
  'encounter',
  'fleet',
  'frail',
  'hideouts',
  'living',
  'map',
  'passengers',
  'rig',
  'spellUses',
  'spirits',
  'stash',
  'strain',
  'summonEffort',
] as const satisfies readonly (keyof WastesWorld)[];

type FightInputs = Pick<WastesWorld, (typeof FIGHT_FIELDS)[number]>;

/** The split counts only while there is one, so a crew together weighs as it always has. */
const fightInputs = (w: WastesWorld): FightInputs =>
  Object.fromEntries(
    FIGHT_FIELDS.filter((f) => f !== 'away' || w.away).map((f) => [f, w[f]]),
  ) as FightInputs;

/**
 * What the trials depend on, to weigh again only when it changes; null without an encounter. Of
 * the encounter, only which foes, how many, how far, and any ambush: a fight reads no more of it.
 */
export function threatKey(w: WastesWorld): string | null {
  const enc = w.encounter;
  if (!enc) return null;
  const encounter = [
    enc.entry,
    enc.count,
    ...(enc.followers ? [enc.followers] : []),
    enc.scouted,
    ...(enc.ambush ? [enc.ambush] : []),
    ...(enc.group ? [enc.group] : []),
    ...(enc.raid ? [enc.raid] : []),
  ];
  return JSON.stringify({ ...fightInputs(w), encounter });
}

/** A seed from what the trials read, never the world's RNG, so the same fight weighs the same. */
export const threatSeed = (key: string): string =>
  `wastes-threat-${createRng(key).state().join('-')}`;

/**
 * The fights the encounter panel offers (EncounterPanel.tsx): on foot or from the working rig or
 * kept vehicle against foes on foot, else the one fight, as when foes hit the camp unseen (Camp)
 * or the crew drives into a camp (Vehicle raids).
 */
export function fightWays(ctx: WastesContext, w: WastesWorld): FightWay[] {
  const enc = w.encounter;
  if (!enc) return [];
  const line = encounterLine(ctx, w, enc);
  const either = !line.ride && !enc.raid && groupRides(w) && enc.ambush !== 'surprised';
  return either ? ['foot', 'rig'] : ['only'];
}

/** Trial fights under way: a copy of what they read, each way's tally, and how many have run. */
export interface Weighing {
  inputs: FightInputs;
  seed: string;
  fights: number;
  ways: FightWay[];
  tallies: { wins: number; downs: number; foughtOn: boolean }[];
  run: number;
}

/** Trial fights for each way the panel offers, none run yet; null without an encounter. */
export function startWeighing(ctx: WastesContext, w: WastesWorld, fights: number): Weighing | null {
  const key = threatKey(w);
  if (!key) return null;
  const ways = fightWays(ctx, w);
  return {
    inputs: structuredClone(fightInputs(w)),
    seed: threatSeed(key),
    fights,
    ways,
    tallies: ways.map(() => ({ wins: 0, downs: 0, foughtOn: false })),
    run: 0,
  };
}

function trialFight(ctx: WastesContext, g: Weighing, at: number, i: number): void {
  const way = g.ways[at] as FightWay;
  const tally = g.tallies[at] as Weighing['tallies'][number];
  const rng = createRng(`${g.seed}-${way}-${i}`);
  // Each trial gets its own copy, so no fight's changes reach the next.
  const b = beginFight(ctx, structuredClone(g.inputs) as WastesWorld, rng, way === 'rig');
  toPartyTurn(b, rng);
  autoResolve(b, rng);
  // With the last foe vehicle wrecked and foes left on foot, the trial fights on.
  while (roadExit(b)) {
    tally.foughtOn = true;
    answerRoadExit(b, false);
    autoResolve(b, rng);
  }
  if (b.winner === 'party') tally.wins += 1;
  const crew = b.combatants.filter((c) => c.side === 'party' && c.kind === 'operator');
  if (crew.some((c) => DOWN.has(c.status))) tally.downs += 1;
}

/** Runs up to `slice` more trial fights; each way's odds once all have run, else null. */
export function weighSome(ctx: WastesContext, g: Weighing, slice: number): Trial[] | null {
  const total = g.ways.length * g.fights;
  for (const end = Math.min(total, g.run + slice); g.run < end; g.run++)
    trialFight(ctx, g, Math.floor(g.run / g.fights), g.run % g.fights);
  if (g.run < total) return null;
  return g.ways.map((way, at) => {
    const t = g.tallies[at] as Weighing['tallies'][number];
    return { way, winRate: t.wins / g.fights, downRate: t.downs / g.fights, foughtOn: t.foughtOn };
  });
}

/** Each fight the panel offers, weighed by trial fights at once; none without an encounter. */
export function weighEncounter(
  ctx: WastesContext,
  w: WastesWorld,
  fights = ctx.content.threat.trialFights,
): Trial[] {
  const g = startWeighing(ctx, w, fights);
  return g ? (weighSome(ctx, g, Infinity) as Trial[]) : [];
}
