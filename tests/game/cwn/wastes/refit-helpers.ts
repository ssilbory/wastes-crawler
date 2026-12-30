import type {
  Operator,
  OperatorItem,
  Part,
  WastesWorld,
} from '../../../../src/data/schemas/cwn/index.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept, operator } from './helpers.ts';
import { calm } from './split-helpers.ts';

export const car = { model: 'car', hp: 30, fuel: 5, fault: false };
export const fitting = (id: string): Part => ({ kind: 'fitting', id });
export const gun = (id: string): Part => ({ kind: 'weapon', id });
export const carried = (id: string, patch: Partial<OperatorItem> = {}): OperatorItem => ({
  kind: 'weapon',
  id,
  quantity: 1,
  ...patch,
});

/** A crew in the stock rig at a garage no foes come near, with scrap and an empty car kept. */
export function atGarage(
  crew: Operator[] = [operator('a', { inventory: [] }), operator('b', { inventory: [] })],
  ctx: WastesContext = calm,
): WastesWorld {
  const w = newWastesWorld(ctx, crew, createRng('refit'));
  w.stash.scrap = 100_000;
  w.fleet = [kept(car, 'vehicle-1')];
  return w;
}

/** The rig built on this chassis. */
export function design(
  w: WastesWorld,
  model: string,
  fittings: string[] = [],
  weapons: string[] = [],
): void {
  w.rig.design = { model, fittings, weapons };
}
