// Checks for the grounds of Chrome fights on foot (docs/rules-adaptation.md, Chrome Wastes: Cover
// spots): both sides have cover of each kind, and never enough heavy cover for six. The foes who
// have none are all in the game.
import type { CwnData, FightGrounds, LadderContent, WastesContent } from './schemas/cwn/index.ts';
import { GroundPlaceSchema } from './schemas/cwn/index.ts';

const MOST_HEAVY = 5;

export function groundProblems(
  g: FightGrounds,
  data: Pick<CwnData, 'npcs'>,
  w: Pick<WastesContent, 'maps' | 'creatures'>,
  ladder: Pick<LadderContent, 'rungs' | 'magic'>,
): string[] {
  const out: string[] = [];
  const known = {
    npcs: data.npcs,
    creatures: w.creatures,
    rungs: [...ladder.rungs, ...ladder.magic.rungs],
  };
  for (const kind of ['npcs', 'creatures', 'rungs'] as const)
    for (const id of g.openFoes[kind])
      if (!known[kind].some((x) => x.id === id)) out.push(`openFoes/${kind}: unknown ${id}`);
  const maps = new Set(w.maps.map((m) => m.id));
  for (const id of Object.keys(g.maps)) if (!maps.has(id)) out.push(`maps: unknown map ${id}`);
  for (const id of maps) if (!g.maps[id]) out.push(`maps: ${id} has no place`);
  for (const place of GroundPlaceSchema.options)
    if (!g.grounds.some((x) => x.place === place)) out.push(`grounds: none for the ${place}`);
  const ids = new Set<string>();
  for (const x of g.grounds) {
    if (ids.has(x.id)) out.push(`grounds/${x.id}: the id is taken`);
    ids.add(x.id);
    for (const side of ['party', 'enemy'] as const) {
      const pieces = x[side].map((s) => g.pieces[s.piece]);
      for (const cover of ['light', 'heavy'])
        if (!pieces.some((p) => p.cover === cover))
          out.push(`grounds/${x.id}: no ${cover} cover for the ${side}`);
      const heavy = pieces.reduce((n, p) => n + (p.cover === 'heavy' ? p.room : 0), 0);
      if (heavy > MOST_HEAVY) out.push(`grounds/${x.id}: heavy cover for ${heavy} of the ${side}`);
    }
  }
  return out;
}
