// Checks for how foes fight on foot (docs/rules-adaptation.md, Chrome Wastes: Foe roles): everyone
// named is in the game, and a rung named has a boss.
import type { CwnData, FoeRoles, LadderContent, WastesContent } from './schemas/cwn/index.ts';

export function roleProblems(
  roles: FoeRoles,
  data: Pick<CwnData, 'npcs'>,
  w: Pick<WastesContent, 'creatures' | 'machines'>,
  ladder: Pick<LadderContent, 'rungs' | 'magic'>,
): string[] {
  const known = {
    npcs: data.npcs,
    creatures: w.creatures,
    machines: w.machines,
    rungs: [...ladder.rungs, ...ladder.magic.rungs].filter((r) => r.boss),
  };
  return (['npcs', 'creatures', 'machines', 'rungs'] as const).flatMap((kind) =>
    Object.keys(roles[kind])
      .filter((id) => !known[kind].some((x) => x.id === id))
      .map((id) => `${kind}: unknown ${id}`),
  );
}
