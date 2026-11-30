import { describe, expect, it } from 'vitest';
import { quote } from '../../../../src/game/cwn/wastes/doc.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ofRace } from '../mage-fixture.ts';
import { tinyCtx } from './helpers.ts';
import { townCtx } from './town.ts';

// Sam's calls, Chrome Wastes races (8f1).
describe('the races in the wastes', () => {
  it('a troll heals twice the level a night', () => {
    const w = newWastesWorld(
      tinyCtx,
      [
        ofRace('troll', { level: 3, hp: 1, maxHp: 30 }),
        ofRace('orc', { level: 3, hp: 1, maxHp: 30 }),
      ],
      createRng('w'),
      true,
    );
    camp(tinyCtx, w, createRng('c'));
    expect(w.crew.map((o) => o.hp)).toEqual([7, 4]);
  });

  it('a street doc charges a race more for the system, not the surgery', () => {
    const w = newWastesWorld(townCtx, [ofRace('goblin')], createRng('t'), true);
    w.position = { col: 3, row: 1 };
    const human = quote(townCtx, w, 'cranial-jack', false);
    const goblin = quote(townCtx, w, 'cranial-jack', false, 'goblin');
    expect(goblin.fee).toBe(human.fee);
    expect(goblin.price).toBeGreaterThan(human.price);
  });
});
