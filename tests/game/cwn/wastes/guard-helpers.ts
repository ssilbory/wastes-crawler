import type { Guard, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { guardsOf } from '../../../../src/game/cwn/wastes/party.ts';
import { statLine } from '../../../../src/game/cwn/wastes/passengers.ts';
import { ctx } from './helpers.ts';

export const MUSCLE = 'street-muscle';
export const CORP = 'corp-guard';
export const ELITE = 'elite-bodyguard';

/** Puts a guard aboard, unhurt and already hired: street muscle posted with the party. */
export function withGuard(w: WastesWorld, id: string, patch: Partial<Guard> = {}): WastesWorld {
  const type = patch.type ?? MUSCLE;
  const job = ctx.content.guards.find((t) => t.id === type);
  if (!job) throw new Error(`no guards of type ${type}`);
  const { npc, wage } = job;
  const { hp } = statLine(ctx, { npc });
  w.passengers = [
    ...w.passengers,
    { id, kind: 'guard', type, name: id, npc, hp, wage, strain: 0, post: 'party', ...patch },
  ];
  return w;
}

export const guardIds = (w: WastesWorld): string[] => guardsOf(w).map((g) => g.id);

export function guardOf(w: WastesWorld, id: string): Guard {
  const g = guardsOf(w).find((x) => x.id === id);
  if (!g) throw new Error(`no guard ${id}`);
  return g;
}
