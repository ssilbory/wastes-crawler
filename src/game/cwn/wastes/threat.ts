// How a wastes encounter looks before the crew meets it, by the fantasy's method (trial fights,
// src/game/world/difficulty.ts): the crew as it stands fights it many times on auto-resolve. Each
// trial runs on a copy of the world and its own seeded stream, never the world or its RNG.
import type { WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { createRng } from '../../../rules/rng.ts';
import { autoResolve, toPartyTurn } from '../combat/ai.ts';
import { answerRoadExit, roadExit } from '../combat/driving.ts';
import type { Status } from '../combat/types.ts';
import { beginFight } from './encounters.ts';
import { viewOf } from './map.ts';
import type { WastesContext } from './world.ts';

/** On foot or from the rig, when the encounter panel offers both; else its one fight. */
export type FightWay = 'foot' | 'rig' | 'only';

export interface Trial {
  way: FightWay;
  winRate: number;
  /** The share of trials in which one of the crew ends mortally wounded, stabilized, down, or dead. */
  downRate: number;
}

/** Trial fights per way of fighting. */
export const TRIAL_FIGHTS = 100;

const DOWN: ReadonlySet<Status> = new Set(['mortal', 'stable', 'down', 'dead']);

/** A seed from the world's RNG state, read without advancing it. */
export const threatSeed = (w: WastesWorld): string => `wastes-threat-${w.rng.join('-')}`;

/** The fights the encounter panel offers: on foot or from a working rig against foes on foot. */
export function fightWays(ctx: WastesContext, w: WastesWorld): FightWay[] {
  const enc = w.encounter;
  if (!enc) return [];
  const line = viewOf(ctx.content, w.map).map.encounters[enc.entry] as WastesEncounter;
  return !line.ride && w.rig.hp > 0 ? ['foot', 'rig'] : ['only'];
}

export function trialFights(
  ctx: WastesContext,
  w: WastesWorld,
  way: FightWay,
  seed: string,
  fights: number,
): Trial {
  let wins = 0;
  let downs = 0;
  for (let i = 0; i < fights; i++) {
    const rng = createRng(`${seed}-${way}-${i}`);
    const b = beginFight(ctx, structuredClone(w), rng, way === 'rig');
    toPartyTurn(b, rng);
    autoResolve(b, rng);
    // With the last foe vehicle wrecked and foes left on foot, the trial fights on.
    if (roadExit(b)) {
      answerRoadExit(b, false);
      autoResolve(b, rng);
    }
    if (b.winner === 'party') wins += 1;
    const crew = b.combatants.filter((c) => c.side === 'party' && c.kind === 'operator');
    if (crew.some((c) => DOWN.has(c.status))) downs += 1;
  }
  return { way, winRate: wins / fights, downRate: downs / fights };
}

/** Each fight the panel offers, weighed by trial fights; none without an encounter. */
export function weighEncounter(ctx: WastesContext, w: WastesWorld, fights = TRIAL_FIGHTS): Trial[] {
  const seed = threatSeed(w);
  return fightWays(ctx, w).map((way) => trialFights(ctx, w, way, seed, fights));
}
