import { expect } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { driveIn } from '../../../../src/game/cwn/wastes/drive-in.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp, campOf, JACKALS } from '../crawl/raid-helpers.ts';
import { ctx, kept, operator } from './helpers.ts';
import { away } from './split-helpers.ts';

export const { hideout: jackals } = campOf();
export const CAMP = { col: jackals.col, row: jackals.row };
/** A hex beside the Jackals' camp. */
export const BESIDE = { col: 15, row: 4 };
const car = { model: 'car', hp: 30, fuel: 5, fault: false };

/** Three operators in the rig beside the Jackals' camp, its lead bought, six holding it. */
export function beside(): WastesWorld {
  const w = newWastesWorld(
    ctx,
    ['a', 'b', 'c'].map((id) => operator(id)),
    createRng('drive'),
  );
  w.position = { ...BESIDE };
  w.leads = [JACKALS];
  w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 6, ran: false } };
  return w;
}

/** The party out in the car on the camp's hex, b at the wheel. */
export function inCar(): WastesWorld {
  const w = byCamp();
  w.fleet = [{ ...kept(car), driver: 'b' }];
  away(w).vehicle = 'vehicle-1';
  return w;
}

/** The content with at most `out` of the Jackals coming out against vehicles. */
export function limited(out: number): typeof ctx {
  const drive = { aboard: 1, waveSize: 10, waveEvery: 2, out };
  const maps = ctx.content.maps.map((m) => ({
    ...m,
    hideouts: m.hideouts.map((h) => (h.id === JACKALS ? { ...h, drive } : h)),
  }));
  return { ...ctx, content: { ...ctx.content, maps } };
}

export const WRECK = { status: 'destroyed', hp: 0 } as const;

/**
 * Drives in, then ends the fight as given: every defender down on a win, `fallen` on a loss, and
 * the camp's vehicle, if it has one, as `car` says.
 */
export function fight(
  w: WastesWorld,
  winner: 'party' | 'enemy',
  fallen: string[] = [],
  escaped = false,
  car: Partial<Pick<Combatant, 'status' | 'hp'>> = winner === 'party' ? WRECK : {},
  by = ctx,
) {
  expect(driveIn(by, w, JACKALS)).toBeNull();
  const b = beginFight(by, w, createRng('fight'));
  for (const c of b.combatants) {
    const down = winner === 'party' ? c.side === 'enemy' : fallen.includes(c.id);
    if (c.id === 'ride-0') Object.assign(c, car);
    else if (down) Object.assign(c, { status: 'dead', hp: 0 });
  }
  Object.assign(b, { winner, escaped });
  endFight(by, w, b, createRng('after'));
  return b;
}
