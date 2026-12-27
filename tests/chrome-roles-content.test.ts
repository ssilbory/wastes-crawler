import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadFoeRoles, loadLadder, loadWastes } from '../src/data/cwn.ts';
import { roleProblems } from '../src/data/roles-check.ts';
import type { FoeRole, FoeRoles } from '../src/data/schemas/cwn/index.ts';
import { creatureCombatant } from '../src/game/cwn/combat/creatures.ts';
import { npcCombatant } from '../src/game/cwn/combat/foes.ts';
import type { Combatant } from '../src/game/cwn/combat/types.ts';
import { cwn, rules } from './game/cwn/fixture.ts';

const roles = loadFoeRoles();
const w = loadWastes();
const ladder = loadLadder();
const check = (x: FoeRoles) => roleProblems(x, loadCwnSrd(), w, ladder);

const by = <T extends { id: string }>(list: readonly T[], id: string) =>
  list.find((x) => x.id === id) as T;
const npc = (id: string) => npcCombatant(cwn, by(cwn.npcs, id), 0, 'close');
const creature = (id: string) => creatureCombatant(cwn, rules, by(w.creatures, id), 0, 'close');
const closes = (c: Combatant) => c.weapons.some((x) => x.melee && x.id !== 'unarmed-attack');
const shoots = (c: Combatant) => c.weapons.some((x) => !x.melee);
const way = (r: FoeRole) => (typeof r === 'string' ? r : r.leader);

describe('the shipped foe roles', () => {
  it('name foes and bosses in the game', () => {
    expect(check(roles)).toEqual([]);
  });

  it('make rushers of those with a blade, and shooters of those with a gun', () => {
    const foes: [string, FoeRole, Combatant][] = [
      ...Object.entries(roles.npcs).map(
        ([id, r]) => [id, r, npc(id)] as [string, FoeRole, Combatant],
      ),
      ...Object.entries(roles.creatures).map(
        ([id, r]) => [id, r, creature(id)] as [string, FoeRole, Combatant],
      ),
    ];
    for (const [id, role, c] of foes)
      expect([id, way(role) === 'rusher' ? closes(c) : shoots(c)]).toEqual([id, true]);
  });

  it('make every rung’s boss a leader', () => {
    const bosses = [...ladder.rungs, ...ladder.magic.rungs].filter((r) => r.boss).map((r) => r.id);
    expect(Object.keys(roles.rungs).sort()).toEqual([...bosses].sort());
    expect(Object.values(roles.rungs).every((r) => typeof r === 'object')).toBe(true);
  });
});

describe('the roles check', () => {
  it('flags those who aren’t in the game, and a rung with no boss', () => {
    const bad: FoeRoles = {
      npcs: { nobody: 'rusher' },
      creatures: { unicorn: 'rusher' },
      machines: { toaster: 'shooter' },
      rungs: { warden: { leader: 'shooter' } },
    };
    expect(check(bad)).toEqual([
      'npcs: unknown nobody',
      'creatures: unknown unicorn',
      'machines: unknown toaster',
      'rungs: unknown warden',
    ]);
  });
});
