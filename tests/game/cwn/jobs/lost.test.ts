import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { dropLostJobs, showTargets } from '../../../../src/game/cwn/jobs/progress.ts';
import { dropLostProjects } from '../../../../src/game/cwn/wastes/mod-projects.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { ctx } from '../wastes/helpers.ts';
import { crew } from './helpers.ts';

const active = { status: 'active' as const, step: 0, acceptedDay: 1 };
const LOST = 'A job no one has work for any more is dropped.';

/** A saved game as the app loads it. */
function loaded(w: WastesWorld): WastesWorld {
  const saved = parseWastesWorld(wastesWorldText(w)) as WastesWorld;
  dropLostJobs(ctx, saved);
  dropLostProjects(ctx, saved);
  showTargets(ctx, saved);
  return saved;
}

describe('a saved job the content no longer has', () => {
  it('is dropped with its cargo, whatever its state, and the rest stay', () => {
    const w = crew();
    w.quests = { gone: active, over: { ...active, status: 'done' }, 'cargo-suburbs': active };
    const kept = { job: 'cargo-suburbs', item: 'water filters' };
    w.stash.cargo = [{ job: 'gone', item: 'a crate' }, kept];
    const saved = loaded(w);
    expect(saved.quests).toEqual({ 'cargo-suburbs': active });
    expect(saved.stash.cargo).toEqual([kept]);
    expect(saved.log.slice(-2)).toEqual([LOST, LOST]);
    const { length } = saved.log;
    dropLostJobs(ctx, saved);
    expect(saved.log).toHaveLength(length);
  });

  it('goes in the same load as a lost mod project, and a real job is still charted', () => {
    const w = crew();
    w.quests = { gone: active, 'transit-records': active };
    w.explored = {};
    w.modProjects = [{ serial: 'rifle-1', mod: 'gone', left: 3, paid: 0 }];
    w.modWork = { a: 'rifle-1' };
    const saved = loaded(w);
    expect(saved).toMatchObject({
      quests: { 'transit-records': active },
      explored: { 'city-edge': ['12,7'] },
      modProjects: [],
      modWork: {},
    });
    expect(saved.log.slice(-2)).toEqual([LOST, 'Mod work that can’t be finished is called off.']);
  });
});
