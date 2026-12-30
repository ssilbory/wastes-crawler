// What a crew finds in a site, in dollars (docs/rules-adaptation.md, Chrome Wastes: Money): bullets
// and scrap at their worth, fuel at its price, and gear and magic at what a trade post pays.
// Special components have no price, so they are counted; implants aren't, as nobody buys them.
import type { Operator, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import type { Battle } from '../../src/game/cwn/combat/types.ts';
import { magicWorth } from '../../src/game/cwn/wastes/magic-market.ts';
import { worth } from '../../src/game/cwn/wastes/market.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

export interface Haul {
  /** All but the magic, which would swamp it. */
  dollars: number;
  magic: number;
  components: number;
}

const gearWorth = (crew: readonly Operator[]): number =>
  crew
    .flatMap((o) => o.inventory)
    .reduce((n, i) => n + (i.serial ? 0 : i.quantity * worth(ctx, i.kind, i.id)), 0);

function held(w: WastesWorld, crew: readonly Operator[]): Haul {
  const { bullet, scrap } = ctx.content.currency;
  const magic = [...w.stash.magic, ...w.stash.grimoires];
  return {
    dollars:
      w.stash.bullets * bullet +
      w.stash.scrap * scrap +
      (w.rig.fuel + w.rig.spare) * ctx.content.fuel.unitPrice +
      gearWorth(crew),
    magic: magic.reduce((n, m) => n + magicWorth(ctx, m.uid, w), 0),
    components: w.stash.components,
  };
}

/** Does something that may leave loot, and says what it left; a dead operator's gear isn't a loss. */
export function lootFrom<T>(w: WastesWorld, act: () => T): [T, Haul] {
  const crew = w.crew;
  const before = held(w, []);
  const out = act();
  const alive = crew.filter((o) => w.crew.some((x) => x.id === o.id));
  const now = held(w, w.crew);
  return [
    out,
    {
      dollars: now.dollars - before.dollars - gearWorth(alive),
      magic: now.magic - before.magic,
      components: now.components - before.components,
    },
  ];
}

/** The crew's rounds in a fight, in their guns and out of them. */
export const roundsLeft = (b: Battle): number =>
  b.combatants
    .filter((c) => c.kind === 'operator')
    .reduce(
      (n, c) =>
        n +
        (c.spareRounds ?? 0) -
        c.weapons.reduce((t, g) => t + ((g.magazine ?? 0) - (g.loaded ?? 0)), 0),
      0,
    );
