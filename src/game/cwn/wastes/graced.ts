// A Graced's arts at the rig (vendor/cwn-srd/ 6.3.1, 6.3.2), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes Graced): arts bought work at once, and the player
// picks which go dark while cyber leaves too few art points.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Result } from '../advance.ts';
import { buyArt, setDarkArts } from '../graced.ts';
import { elsewhere, member } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

function apply(w: WastesWorld, id: string, r: Result, line: string): string | null {
  if (!r.ok) return r.reason;
  replaceOperator(w, id, r.operator);
  addLog(w, line);
  return null;
}

/** Buys an art with the operator's free art points (Arcane Skill with its skill). */
export function learnArt(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  art: string,
  skill: string | null = null,
): string | null {
  const o = member(w, id);
  if (!o) return elsewhere(w, id) ?? 'no such operator';
  const name = ctx.data['graced-arts'].find((a) => a.id === art)?.name ?? art;
  return apply(w, id, buyArt(ctx.data, ctx.rules, o, art, skill), `${o.name} masters ${name}.`);
}

/** Lets these arts go dark, and lights the rest, as the art points allow (6.3.2). */
export function darkenArts(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  dark: readonly string[],
): string | null {
  const o = member(w, id);
  if (!o) return elsewhere(w, id) ?? 'no such operator';
  return apply(
    w,
    id,
    setDarkArts(ctx.data, o, dark, ctx.rules.mods),
    dark.length > 0
      ? `${o.name} lets ${dark.length} of their arts go dark.`
      : `${o.name}'s arts are all lit.`,
  );
}
