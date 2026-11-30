import { describe, expect, it } from 'vitest';
import { aim } from '../../../../src/game/cwn/combat/attack.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { magicWeaponLine } from '../../../../src/game/cwn/combat/weapon-lines.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { stow } from '../../../../src/game/cwn/wastes/magic-items.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { cwn } from '../fixture.ts';
import { foe, nth } from '../combat/helpers.ts';
import { operator, tinyCtx } from './helpers.ts';

// vendor/cwn-srd/ 6.4.3; Sam's calls, Chrome Wastes magic items.
const byId = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

function fightWith(items: string[]) {
  const w = newWastesWorld(tinyCtx, [operator('a'), operator('b')], createRng('w'), true);
  for (const id of items) {
    const m = stow(tinyCtx, w, id, true);
    w.stash.magic = w.stash.magic.map((x) => (x.uid === m.uid ? { ...x, linked: 'a' } : x));
  }
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  return { w, b: beginFight(tinyCtx, w, createRng('f')) };
}

describe('linked magic in a fight', () => {
  it('adds the weapons, the armor where better, the wards, and the wands', () => {
    const plain = fightWith([]).b;
    const base = byId(plain, 'a');
    const { b } = fightWith([
      'sword-plus-2',
      'medium-armored-suit-plus-1',
      'ward-physical-2',
      'ward-evasion-1',
      'ward-mental-1',
      'ward-luck-1',
      'ward-ac-1',
      'ward-soak',
      'wand-stun',
    ]);
    const a = byId(b, 'a');
    const sword = a.weapons.find((x) => x.name === 'Sword +2');
    expect(sword?.id).toBe('magic:magic-1');
    expect(a.rangedAc).toBeGreaterThan(base.rangedAc);
    expect(a.physicalSave).toBe(base.physicalSave - 2);
    expect(a.evasionSave).toBe(base.evasionSave - 1);
    expect(a.mentalSave).toBe(base.mentalSave - 1);
    expect(a.luckSave).toBe(base.luckSave - 1);
    expect(a.soak).toBeGreaterThanOrEqual(base.soak + 5);
    expect(a.wands).toMatchObject([{ uid: 'magic-9', name: 'Wand of Stunning', charges: 4 }]);
    expect(byId(b, 'b').wands).toEqual([]);
    const ghost = foe('gh', { kind: 'spirit', band: 'melee' });
    ghost.spirit = { form: 'spirit', powers: [] } as unknown as Combatant['spirit'];
    a.band = 'melee';
    expect(aim(b, a, sword as NonNullable<typeof sword>, ghost).ok).toBe(true);
  });

  it('keeps worse armor off, and gives wand charges back after', () => {
    const { w, b } = fightWith(['street-leathers-plus-1', 'wand-curse']);
    const plain = byId(fightWith([]).b, 'a');
    expect(byId(b, 'a').rangedAc).toBe(Math.max(plain.rangedAc, 14));
    nth(byId(b, 'a').wands, 0).charges = 1;
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, createRng('g'));
    expect(w.stash.magic.find((m) => m.item === 'wand-curse')?.charges).toBe(1);
    expect(w.stash.magic.find((m) => m.item === 'street-leathers-plus-1')?.charges).toBeNull();
  });

  it('skips weapons that can’t be fought with, and unknown items', () => {
    const o = operator('a');
    expect(
      magicWeaponLine(
        cwn,
        o,
        0,
        { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
        {
          base: 'grenade-frag',
          bonus: 1,
          name: 'X',
        },
        'u',
      ),
    ).toBeNull();
    const odd = {
      ...tinyCtx,
      rules: {
        ...tinyCtx.rules,
        magic: {
          ...tinyCtx.rules.magic,
          treasure: {
            ...tinyCtx.rules.magic.treasure,
            items: [
              ...tinyCtx.rules.magic.treasure.items,
              {
                id: 'boom',
                name: 'Boom',
                price: 1,
                kind: 'weapon' as const,
                base: 'grenade-frag',
                bonus: 1,
              },
            ],
          },
        },
      },
    };
    const g = newWastesWorld(odd, [operator('a')], createRng('w'), true);
    g.stash.magic = [{ uid: 'u', item: 'boom', identified: true, linked: 'a', charges: null }];
    g.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const gb = beginFight(odd, g, createRng('f'));
    expect(byId(gb, 'a').weapons.some((x) => x.name === 'Boom')).toBe(false);
    const { w } = fightWith([]);
    w.stash.magic = [{ uid: 'u', item: 'nonesuch', identified: true, linked: 'a', charges: null }];
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(byId(b, 'a').wands).toEqual([]);
  });
});
