import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { chase, type ChaseResult } from '../../game/cwn/wastes/road.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { chaseScene, type ChaseScene } from '../../render/chase-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { roadGetaway } from './EncounterPanel.tsx';

/**
 * The chase in the map's place: foes in vehicles at the rig, then the last chase's dice, kept on
 * screen until the crew drives on or fights (phase 9d).
 */
export function useChase(
  ctx: WastesContext,
  world: WastesWorld,
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void,
) {
  const [last, setLast] = useState<{ scene: ChaseScene; result: ChaseResult } | null>(null);
  const scene = chaseScene(ctx, world);
  return {
    shown: last ?? (scene ? { scene, result: null } : null),
    clear: () => setLast(null),
    run: () =>
      play((w, rng) => {
        const r = chase(ctx, w, rng);
        if (typeof r === 'string') return r;
        if (scene) setLast({ scene, result: r });
        roadGetaway(w);
        return null;
      }),
  };
}
