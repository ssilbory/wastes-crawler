import type { FittedMod, Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { GearKind } from '../../../../src/game/cwn/gear-mods.ts';
import { crewGear, type GearLine } from '../../../../src/game/cwn/wastes/modded-gear.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator, tinyCtx } from './helpers.ts';
import { townCtx } from './town.ts';

/** An operator with no Int or Con modifier, keeping up three mods a level of Fix; null has none. */
export const tech = (id: string, fix: number | null, patch: Partial<Operator> = {}): Operator =>
  operator(id, {
    foci: [],
    ...patch,
    skills: { ...(fix === null ? {} : { fix }), ...patch.skills },
  });

export const tinker = (level: number) => ({ id: 'tinker', level });

/** A crew with parts and scrap, on a rig with no mods. */
export function shop(crew: Operator[], ctx: WastesContext = tinyCtx): WastesWorld {
  const w = newWastesWorld(ctx, crew, createRng('mods'));
  Object.assign(w.rig, { mods: [], factory: [] });
  Object.assign(w.stash, { components: 5, scrap: 100_000 });
  return w;
}

/** The same at the town, which has a clinic as well as a garage. */
export function inTown(crew: Operator[]): WastesWorld {
  const w = shop(crew, townCtx);
  w.position = { col: 3, row: 1 };
  return w;
}

export const gearOf = (w: WastesWorld, owner: string, kind: GearKind, n = 0): GearLine => {
  const all = crewGear(townCtx, w).filter((g) => g.place.owner === owner && g.target.kind === kind);
  return all[n] as GearLine;
};

export const modded = (id: string, serial: string, mods: FittedMod[]) => ({
  kind: 'weapon' as const,
  id,
  quantity: 1,
  serial,
  mods,
});

export const drone = (patch: Partial<Operator['drones'][number]> = {}) => ({
  model: 'roach',
  fittings: [],
  weapons: [],
  hp: 8,
  focusGear: false,
  ...patch,
});
