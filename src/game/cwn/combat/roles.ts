// How foes fight on foot (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Foe roles): rushers
// close in and strike, shooters fire from cover, and leaders do one or the other.
import type { FoeRole, FoeRoles } from '../../../data/schemas/cwn/index.ts';
import type { Battle, Combatant } from './types.ts';

export interface Role {
  fights: 'rusher' | 'shooter';
  leads: boolean;
}

const LISTS = { npc: 'npcs', creature: 'creatures', machine: 'machines' } as const;

function listed(roles: FoeRoles, c: Combatant, rung: string | null): FoeRole | undefined {
  const { look } = c;
  const own = look && look.from !== 'sentry' ? roles[LISTS[look.from]][look.id] : undefined;
  return (c.boss && rung !== null ? roles.rungs[rung] : undefined) ?? own;
}

/** Gives the foes who have one in the content their role; `rung` is the boss fought for. */
export function giveRoles(b: Battle, roles: FoeRoles, rung: string | null = null): void {
  for (const c of [...b.combatants, ...(b.waves ?? []).flatMap((w) => w.combatants)]) {
    const role = c.side === 'enemy' ? listed(roles, c, rung) : undefined;
    if (c.leads) {
      const own = typeof role === 'object' ? role.leader : role;
      c.role = { fights: own ?? roleOf(c).fights, leads: true };
      continue;
    }
    if (role === undefined) continue;
    c.role =
      typeof role === 'string'
        ? { fights: role, leads: false }
        : { fights: role.leader, leads: true };
  }
}

/** A foe's role: the one it was given, else as its weapons say. */
export function roleOf(c: Combatant): Role {
  const blades = c.weapons.length > 0 && c.weapons.every((w) => w.melee);
  return c.role ?? { fights: blades ? 'rusher' : 'shooter', leads: false };
}
