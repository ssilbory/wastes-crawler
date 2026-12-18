import { describe, expect, it } from 'vitest';
import { handoverView } from '../../src/render/split-view.ts';
import { CORP, withGuard } from '../game/cwn/wastes/guard-helpers.ts';
import { calm, crewOut, fightTo, splitCrew, thugs } from '../game/cwn/wastes/split-helpers.ts';

describe('guards when play comes back to the rig', () => {
  it('are named as lost with a dead party, and among those the rig plays on with', () => {
    const w = splitCrew(
      ['c', 'r'],
      { bullets: 0 },
      withGuard(withGuard(crewOut(), 'g'), 'r', { type: CORP }),
    );
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'dead' });
    expect(handoverView(calm, w)?.lines).toEqual([
      'No one who left on foot is alive.',
      'Gone with the party: g.',
      'The party carried nothing to lose.',
      'You play on from the rig at 3,2, with c and r.',
    ]);
  });

  it('come in with a beaten party’s survivors', () => {
    const w = splitCrew(['c'], { bullets: 0 }, withGuard(crewOut(), 'g'));
    w.stash.bullets = 1000;
    w.encounter = thugs();
    fightTo(calm, w, 'enemy', { a: 'dead', b: 'down', g: 'down' });
    expect(handoverView(calm, w)?.lines[0]).toBe(
      'Those at the rig spent a day bringing in b and g.',
    );
  });
});
