import { describe, expect, it } from 'vitest';
import { playSide } from '../../../../src/game/cwn/combat/ai.ts';
import { layGround } from '../../../../src/game/cwn/combat/ground.ts';
import { holdersOf } from '../../../../src/game/cwn/combat/spots.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { rules } from '../fixture.ts';
import { battle, fighter, foe, weapon } from './helpers.ts';
import { KINDS } from './seeded-fights.ts';
import { playOut, restlessTurn } from './seeded-play.ts';
import { low } from './spell-helpers.ts';

describe('the ground (Sam’s calls: Cover spots)', () => {
  const openFoes = {
    npcs: ['breaching-team-member', 'breaching-team-commander'],
    creatures: ['vr-trooper'],
    rungs: [],
  };
  const hard = { ...rules, grounds: { ...rules.grounds, openFoes } };
  const lay = (seed: string, list = [fighter('a'), foe('g')], by = rules) => {
    const rng = createRng(seed);
    const before = rng.state();
    const b = layGround(battle(list), rng, by, 'street');
    expect(rng.state()).toEqual(before);
    return b;
  };

  it('is the same for the same fight, differs from fight to fight, and is laid once', () => {
    expect(lay('one').ground).toEqual(lay('one').ground);
    const kinds = new Set(
      Array.from({ length: 30 }, (_, i) => JSON.stringify(lay(`f${i}`).ground)),
    );
    expect(kinds.size).toBe(3);
    const b = lay('one');
    const was = b.ground;
    expect(layGround(b, createRng('two'), rules, 'tunnel').ground).toBe(was);
  });

  it('is never laid with a vehicle in the fight or on its way', () => {
    const car = foe('car', { kind: 'vehicle' });
    expect(lay('v', [fighter('a'), car]).ground).toBeUndefined();
    const b = battle([fighter('a')], { waves: [{ round: 2, combatants: [car] }] });
    expect(layGround(b, createRng('w'), rules, 'street').ground).toBeUndefined();
    const nowhere = layGround(battle([fighter('a')]), createRng('w'), rules, undefined);
    expect(nowhere.ground).toBeUndefined();
  });

  it('gives the crew alone cover against the foes listed, now or in a wave to come', () => {
    const list = [
      { from: 'npc', id: 'breaching-team-member' },
      { from: 'npc', id: 'breaching-team-commander' },
      { from: 'creature', id: 'vr-trooper' },
    ] as const;
    const thug = () => foe('g', { look: { from: 'npc', id: 'gang-member' } });
    const open = (...them: Combatant[]) => lay('open', [fighter('a'), ...them], hard).ground;
    const usual = open(thug())?.spots ?? [];
    const of = (side: string) => usual.filter((x) => x.side === side);
    expect(of('enemy').length).toBeGreaterThan(2);
    for (const look of list) {
      const h = foe('h', { look });
      expect(open(thug(), h)?.spots).toEqual(of('party'));
      const later = battle([fighter('a'), thug()], { waves: [{ round: 3, combatants: [h] }] });
      layGround(later, createRng('open'), hard, 'street');
      expect(later.ground?.spots).toEqual(of('party'));
      // One on the crew's side changes nothing, nor does another kind of foe by the same id.
      const ally = fighter('h', { look });
      expect(open(ally, thug())?.spots).toEqual(usual);
      const other = foe('h', { look: { from: 'machine', id: look.id } });
      expect(open(other)?.spots).toEqual(usual);
    }
  });

  it('leaves foes with none where they stand, and the crew still take theirs', () => {
    const gun = weapon();
    const a = fighter('a', { weapons: [gun], hp: 90, maxHp: 90 });
    const h = foe('h', { weapons: [gun], hp: 90, look: { from: 'creature', id: 'vr-trooper' } });
    const b = lay('open', [a, h], hard);
    for (let i = 0; i < 4; i++) playSide(b, low);
    expect(h.spot).toBeUndefined();
    expect(a.spot).toBeDefined();
  });

  it('holds only those up, on their own side, in its band, and no more than fit', () => {
    let held = 0;
    const kinds = Object.keys(KINDS).filter((k) => k.endsWith('on ground'));
    for (const kind of kinds)
      for (let i = 0; i < 8; i++) {
        const rng = createRng(`spots-${kind}-${i}`);
        const b = (KINDS[kind] as (typeof KINDS)[string])(rng);
        const check = () => {
          for (const x of b.ground?.spots ?? []) {
            const inIt = holdersOf(b, x);
            held += inIt.length;
            expect(inIt.length).toBeLessThanOrEqual(x.room);
            for (const c of inIt) {
              expect([c.status, c.side, c.band]).toEqual(['up', x.side, x.band]);
              expect(['operator', 'npc', 'machine']).toContain(c.kind);
              expect(c.fixed).toBe(false);
            }
          }
        };
        const orders = createRng(`orders-${i}`);
        for (let round = 0; round < 12 && !b.winner; round++) {
          if (b.turn === 'party') restlessTurn(b, rng, orders, check);
          playSide(b, rng);
          check();
        }
        playOut(b, rng, null);
        check();
      }
    expect(held).toBeGreaterThan(500);
  }, 30_000);
});
