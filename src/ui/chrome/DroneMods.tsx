import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { NO_WORKPLACE, rentHere } from '../../game/cwn/wastes/gear-build.ts';
import { pack } from '../../game/cwn/wastes/party.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { gearHere } from '../../render/mod-view.ts';
import { absentNote } from '../../render/split-view.ts';
import { Pages } from '../Pages.tsx';
import { ModBench, type Play } from './ModBench.tsx';

/** The crew's drones and their mods, built at a rented garage (CWN 3.8.2; rules: Gear mods). */
export function DroneMods(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  return (
    <section class="panel wastes-panel" aria-label="Drone mods">
      <h2 class="sr-only">Drone mods</h2>
      <Pages label="Drone bench">
        <p class="hint">
          {pack(world).components} special components. Built and stripped at a rented garage
          {rentHere(ctx, world, 'drone') === null ? `: ${NO_WORKPLACE.drone}` : ''}. A rebuilt drone
          loses its mods.
        </p>
        {absentNote(world) && <p class="hint">{absentNote(world)}</p>}
        <ModBench
          ctx={ctx}
          world={world}
          play={play}
          gear={gearHere(ctx, world).filter((g) => g.target.kind === 'drone')}
        />
      </Pages>
    </section>
  );
}
