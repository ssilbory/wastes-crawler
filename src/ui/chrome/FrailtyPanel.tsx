import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { frailtyPhysicians, treatCrewFrailty } from '../../game/cwn/wastes/clinic.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';

export function FrailtyPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  if (world.frail.length === 0) return null;
  const physicians = frailtyPhysicians(world);
  return (
    <section class="sheet" aria-label="Frailty">
      <h2>Frailty</h2>
      <p class="hint">
        A Healer or Cyberdoc with a medical kit can attempt treatment once per patient. It takes one
        travel step. The attempt is shared with street docs.
      </p>
      {world.crew.map((patient) => {
        const frail = world.frail.find((f) => f.id === patient.id);
        if (!frail) return null;
        return (
          <div key={patient.id}>
            <h3>{patient.name}</h3>
            {frail.tried ? (
              <p>The treatment attempt failed. Try bed rest or Heal Injury.</p>
            ) : (
              <div class="actions">
                {physicians.map((physician) => (
                  <button
                    key={physician.id}
                    type="button"
                    aria-label={`Have ${physician.name} treat ${patient.name}'s Frailty`}
                    onClick={() =>
                      play((w, rng) => treatCrewFrailty(ctx, w, rng, physician.id, patient.id))
                    }
                  >
                    Treat with {physician.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
