import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { endTurn, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { fightWays, threatKey } from '../../../../src/game/cwn/wastes/threat.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { fighter, foe, nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp) on CWN 2.4.2.2 surprise.
const fresh = () => newWastesWorld(tinyCtx, [operator('a', { foci: [] })], createRng('amb'));
const thugs = (ambush?: 'spotted' | 'surprised'): WastesWorld['encounter'] => ({
  entry: 0,
  count: 2,
  hostile: true,
  scouted: false,
  caught: false,
  ...(ambush && { ambush }),
});

describe('a free round for the side that springs the ambush (CWN 2.4.2.2)', () => {
  it('lets the foes act first, then rolls initiative for the rounds after', () => {
    const b = startBattle(scriptedRng([4, 3]), [fighter('a'), foe('t')], undefined, 'party');
    expect(b).toMatchObject({ turn: 'enemy', first: 'enemy', round: 1 });
    expect(b.log).toEqual(['The foes strike first, a free round before initiative.']);
    endTurn(b);
    expect(b).toMatchObject({ turn: 'party', first: 'party', round: 2 });
    expect(b.surprise).toBeUndefined();
    expect(b.log.at(-1)).toBe('Initiative: party 4, foes 3. The party act first.');
  });

  it('works the other way, and ends at once if the free round settles it', () => {
    const b = startBattle(scriptedRng([1, 8]), [fighter('a'), foe('t')], undefined, 'enemy');
    expect(b.log[0]).toBe('The party strikes first, a free round before initiative.');
    nth(b.combatants, 1).status = 'dead';
    endTurn(b);
    expect([b.winner, b.turn]).toEqual(['party', 'party']);
  });
});

describe('a fight with foes at the camp', () => {
  it('finds a surprised crew in the rig, with the foes’ free round', () => {
    const w = fresh();
    w.encounter = thugs('surprised');
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(b.combatants.some((c) => c.kind === 'vehicle' && c.side === 'party')).toBe(true);
    expect([b.turn, b.surprise?.first !== undefined]).toEqual(['enemy', true]);
    w.rig.hp = 0;
    expect(
      beginFight(tinyCtx, w, createRng('f')).combatants.some((c) => c.kind === 'vehicle'),
    ).toBe(false);
  });

  it('is an ordinary fight once the watch spots them', () => {
    const w = fresh();
    w.encounter = thugs('spotted');
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(b.surprise).toBeUndefined();
    expect(b.combatants.some((c) => c.kind === 'vehicle')).toBe(false);
  });

  it('offers one way to fight and no getaway when they hit unseen', () => {
    const w = fresh();
    w.encounter = thugs('spotted');
    expect(fightWays(tinyCtx, w)).toEqual(['foot', 'rig']);
    const spotted = threatKey(w);
    w.encounter = thugs('surprised');
    expect(fightWays(tinyCtx, w)).toEqual(['only']);
    expect(threatKey(w)).not.toBe(spotted);
    w.encounter = thugs();
    expect([spotted, threatKey(w)].every((k) => k !== null)).toBe(true);
    expect(threatKey(w)).not.toBe(spotted);
    w.encounter = thugs('surprised');
    expect(driveOff(tinyCtx, w, scriptedRng([]))).toBe('they have the camp: fight');
  });

  it('comes back from a save, and an older save has no camp plan', () => {
    const w = fresh();
    w.encounter = thugs('surprised');
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    const old: Partial<WastesWorld> = { ...fresh() };
    delete old.campPlan;
    expect(readWastesSlot(JSON.stringify(old))).toMatchObject({ world: { campPlan: null } });
  });
});

describe('one-button travel’s night', () => {
  it('stops for foes at the camp, with the suggested plan', () => {
    // Every die its highest, and the open road certain to bring someone: the roach, seen coming.
    const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
    const sure: WastesContext = {
      ...tinyCtx,
      content: {
        ...tiny,
        maps: tiny.maps.map((m) => ({
          ...m,
          encounterOdds: { road: 1, ordinary: 1, dangerous: 1 },
        })),
      },
    };
    const w = newWastesWorld(sure, [operator('a')], createRng('j'));
    w.position = { col: 2, row: 1 };
    w.steps = 8;
    expect(travelTo(sure, w, { col: 4, row: 1 }, high)).toBeNull();
    expect([w.day, w.position, w.encounter?.ambush]).toEqual([2, { col: 2, row: 1 }, 'spotted']);
  });
});
