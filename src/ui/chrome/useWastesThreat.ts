import { useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  startWeighing,
  threatKey,
  weighSome,
  type Weighing,
} from '../../game/cwn/wastes/threat.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { threatLines } from '../../render/wastes-threat.ts';

/**
 * How the pending encounter looks (render/wastes-threat.ts), from trial fights on their own seed,
 * once `weigh` is set. The trials run a slice at a time between paints, and start over whenever
 * what they read of the world changes (it changes in place, so they are keyed by its contents);
 * null while they run.
 */
export function useWastesThreat(
  ctx: WastesContext,
  w: WastesWorld,
  weigh: boolean,
): string[] | null {
  const key = weigh ? threatKey(w) : null;
  const [shown, setShown] = useState<{ key: string; lines: string[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    const { trialFights, sliceFights, dangers } = ctx.content.threat;
    const weighing = startWeighing(ctx, w, trialFights) as Weighing;
    let timer: ReturnType<typeof setTimeout>;
    const slice = () => {
      const trials = weighSome(ctx, weighing, sliceFights);
      if (trials) setShown({ key, lines: threatLines(dangers, trials) });
      else timer = setTimeout(slice);
    };
    // After the panel paints, so "Weighing the odds…" shows while the trials run.
    timer = setTimeout(slice);
    return () => clearTimeout(timer);
  }, [key]);
  return shown && shown.key === key ? shown.lines : null;
}
