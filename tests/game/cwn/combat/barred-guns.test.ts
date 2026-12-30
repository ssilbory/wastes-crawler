import { describe, expect, it } from 'vitest';
import { autoResolve, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { checkBuild } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { roadSkirmishBattle } from '../../../../src/game/cwn/wastes/road-skirmish.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator } from '../wastes/helpers.ts';
import { atGarage, design } from '../wastes/refit-helpers.ts';
import { calm as ctx } from '../wastes/split-helpers.ts';

const mount = (id: string) => ({ model: 'truck', fittings: [], weapons: [id] });

describe('guns no vehicle can carry', () => {
  it('are refused when a rig is built, a grenade launcher and explosives among them', () => {
    expect(checkBuild(ctx, mount('grnd-launcher')).problem).toBe(
      "the Grnd. Launcher can't be mounted",
    );
    for (const id of ['demo-charge', 'land-mine-anti-pers', 'land-mine-anti-vehc', 'advanced-bow'])
      expect(checkBuild(ctx, mount(id)).problem).toMatch(/can't be mounted$/);
    for (const id of ['rifle', 'rocket-launcher', 'mounted-autogun'])
      expect(checkBuild(ctx, mount(id)).problem).toBeNull();
  });

  it('don’t stop a fight on a rig built before: a grenade launcher has no damage to fire for', () => {
    const w = atGarage([operator('a'), operator('b')]);
    design(w, 'truck', [], ['grnd-launcher', 'rifle']);
    w.stash.bullets = 100;
    const foes = {
      kind: 'npc' as const,
      id: 'gang-member',
      ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 },
      count: 1,
    };
    const rng = createRng('barred');
    const b = roadSkirmishBattle(ctx, w, [foes], 'close', rng);
    expect(b.combatants.find((c) => c.id === 'rig')?.weapons.map((x) => x.name)).toEqual(['Rifle']);
    toPartyTurn(b, rng);
    autoResolve(b, rng);
    expect(b.winner).not.toBeNull();
  });
});
