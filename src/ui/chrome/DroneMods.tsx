import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { NO_WORKPLACE, rentHere } from '../../game/cwn/wastes/gear-build.ts';
import { crewGear } from '../../game/cwn/wastes/modded-gear.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { ModBench, type Play } from './ModBench.tsx';

/** The crew's drones and their mods, built at a rented garage (CWN 3.8.2; rules: Gear mods). */
export function DroneMods(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const gear = crewGear(ctx, world).filter((g) => g.target.kind === 'drone');
  if (gear.length === 0) return null;
  return (
    <section class="sheet" aria-label="Drone mods">
      <h2>Drone mods</h2>
      <p class="hint">
        {world.stash.components} special components. Built and stripped at a rented garage
        {rentHere(ctx, world, 'drone') === null ? `: ${NO_WORKPLACE.drone}` : ''}. A rebuilt drone
        loses its mods.
      </p>
      <ModBench ctx={ctx} world={world} play={play} gear={gear} />
    </section>
  );
}
