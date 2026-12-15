import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { rentHere } from '../../game/cwn/wastes/gear-build.ts';
import { crewGear } from '../../game/cwn/wastes/modded-gear.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { dollars } from './data.ts';
import { ModBench, type Play } from './ModBench.tsx';

/** Mods for a patient's implants, built at the clinic by the crew's own tech (CWN 3.6.6). */
export function CyberMods(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  patient: Operator;
}) {
  const { ctx, world, play, patient } = props;
  const gear = crewGear(ctx, world).filter(
    (g) => g.target.kind === 'cyber' && g.place.owner === patient.id,
  );
  if (gear.length === 0) return null;
  return (
    <div role="group" aria-label="Cyber mods">
      <h3>Cyber mods</h3>
      <p class="hint">
        {world.stash.components} special components. The crew’s own tech builds them, renting the
        clinic’s workshop at {dollars(rentHere(ctx, world, 'cyber') ?? 0)} a day. A removed implant
        loses its mods.
      </p>
      <ModBench key={patient.id} ctx={ctx} world={world} play={play} gear={gear} />
    </div>
  );
}
