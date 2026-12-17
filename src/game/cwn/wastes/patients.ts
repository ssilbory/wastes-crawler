// Who healing reaches in the group being played: the operators, and the guards with them
// (docs/rules-adaptation.md, Chrome Wastes: Hired guards). Each use is a point of System Strain
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.5.2, 2.5.4).
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { NPC_STRAIN_MAX } from '../../../rules/cwn/injury.ts';
import { present, presentGuards } from './party.ts';
import { statLine } from './passengers.ts';
import { strainRoom } from './strain.ts';
import type { WastesContext } from './world.ts';

export interface Patient {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  /** How much more System Strain they can take. */
  room: number;
}

/** Everyone there who can be healed, hurt or not. */
export const everyPatient = (ctx: WastesContext, w: WastesWorld): Patient[] => [
  ...present(w).map((o) => ({
    id: o.id,
    name: o.name,
    hp: o.hp,
    maxHp: o.maxHp,
    room: strainRoom(ctx, w, o),
  })),
  ...presentGuards(w).map((g) => ({
    id: g.id,
    name: g.name,
    hp: g.hp,
    maxHp: statLine(ctx, g).hp,
    room: NPC_STRAIN_MAX - g.strain,
  })),
];

/** Heals a patient up to their full hit points, for a point of System Strain. */
export function heal(w: WastesWorld, p: Patient, healed: number): void {
  const hp = Math.min(p.maxHp, p.hp + healed);
  if (w.crew.some((o) => o.id === p.id)) {
    w.crew = w.crew.map((o) => (o.id === p.id ? { ...o, hp } : o));
    w.strain = { ...w.strain, [p.id]: (w.strain[p.id] ?? 0) + 1 };
  } else
    w.passengers = w.passengers.map((g) =>
      g.kind === 'guard' && g.id === p.id ? { ...g, hp, strain: g.strain + 1 } : g,
    );
}
