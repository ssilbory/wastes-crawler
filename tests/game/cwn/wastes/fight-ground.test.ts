import { describe, expect, it } from 'vitest';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/begin-fight.ts';
import { beginCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { bossFight, rungOf } from '../../../../src/game/cwn/crawl/ladder.ts';
import type { Crawl } from '../../../../src/game/cwn/crawl/levels.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, operator } from './helpers.ts';

const met = (map: string, fromRig = false, id?: string) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('met'));
  w.map = map;
  const at = ctx.content.maps.find((m) => m.id === map);
  const entry = at?.encounters.findIndex((e) => !e.ride && (!id || e.id === id)) ?? 0;
  w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
  return beginFight(ctx, w, createRng('fight'), fromRig);
};

/** A rung's boss and guards, met in the site they hold. */
const holding = (rung: string) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('boss'));
  const at = { x: 0, y: 0 };
  const fight = bossFight(ctx, createRng('guards'), 0, { kind: 'boss', at, rung });
  const crawl: Partial<Crawl> = { site: rungOf(ctx, rung).site, level: 0, at, facing: 'n', fight };
  w.crawl = crawl as Crawl;
  return beginCrawlFight(ctx, w, createRng('fight'));
};
const sides = (b: Battle) => [...new Set((b.ground?.spots ?? []).map((x) => x.side))];

describe('the ground of a fight in the wastes (Sam’s calls: Cover spots)', () => {
  it('goes by the map', () => {
    expect(met('dead-suburbs').ground?.place).toBe('street');
    expect(met('deep-wastes').ground?.place).toBe('wastes');
  });

  it('has none with the crew in the rig', () => {
    const b = met('deep-wastes', true);
    expect(b.combatants.some((c) => c.kind === 'vehicle')).toBe(true);
    expect(b.ground).toBeUndefined();
  });

  it('has no cover for the Dogfather and his guards, and has it for the rest', () => {
    expect(sides(met('deep-wastes', false, 'breaching-team-member'))).toEqual(['party', 'enemy']);
    expect(sides(met('hollow-reach', false, 'vr-trooper'))).toEqual(['party', 'enemy']);
    expect(sides(holding('dogfather'))).toEqual(['party']);
    expect(sides(met('deep-wastes', false, 'veteran-gang-gunman'))).toEqual(['party', 'enemy']);
    expect(sides(holding('razor'))).toEqual(['party', 'enemy']);
  });
});
