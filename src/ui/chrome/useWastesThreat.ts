import { useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { weighEncounter } from '../../game/cwn/wastes/threat.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { threatLines } from '../../render/wastes-threat.ts';

/**
 * How the pending encounter looks (render/wastes-threat.ts), from trial fights on their own seed.
 * Weighed again whenever the world moves on (the world changes in place, so it is keyed by its
 * contents); null while the trials run.
 */
export function useWastesThreat(ctx: WastesContext, w: WastesWorld): string[] | null {
  const key = w.encounter ? JSON.stringify(w) : null;
  const [shown, setShown] = useState<{ key: string; lines: string[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    // After the panel paints, so "Weighing the odds…" shows while the trials run.
    const timer = setTimeout(() => setShown({ key, lines: threatLines(ctx.content.threat.dangers, weighEncounter(ctx, w)) }));
    return () => clearTimeout(timer);
  }, [key]);
  return shown && shown.key === key ? shown.lines : null;
}
