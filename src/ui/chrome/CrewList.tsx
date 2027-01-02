import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { frailtyPhysicians, treatCrewFrailty } from '../../game/cwn/wastes/clinic.ts';
import { putOff } from '../../game/cwn/wastes/parting.ts';
import { elsewhere } from '../../game/cwn/wastes/party.ts';
import { aboard } from '../../game/cwn/wastes/passengers.ts';
import { rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { crewRows, toSpend } from '../../render/campaign-view.ts';
import { wageText } from '../../render/guard-view.ts';
import { hasLevelChoices, levelProgress } from '../../render/level-progress.ts';
import { passengerNote } from '../../render/passenger-view.ts';
import { rigReason } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { GuardActions, GuardText } from './GuardEntry.tsx';
import { LevelUpDialog } from './LevelUpDialog.tsx';
import { ListDetail } from '../ListDetail.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * Everyone in the rig or away from it: the crew's level-ups (CWN 2.7.1), Frailty, and sheets, the
 * hired guards and their wages, and passengers.
 */
export function CrewList(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: OpenSheet;
  /** An operator to pick, and focus, on coming here. */
  show: { key: string } | null;
}) {
  const { ctx, world, play } = props;
  const [leveling, setLeveling] = useState<string | null>(null);
  const { xp } = ctx.ladder;
  const physicians = frailtyPhysicians(world);
  const parked = rigReason(world);
  const frailty = (o: Operator) => world.frail.find((f) => f.id === o.id);
  const operatorText = (o: Operator) => {
    const frail = frailty(o);
    return (
      <>
        <p>{levelProgress(o)}</p>
        <p>{hasLevelChoices(o) ? `To spend: ${toSpend(o)}.` : 'No points or picks to spend.'}</p>
        {frail && !frail.tried && elsewhere(world, o.id) && (
          <p class="hint">{elsewhere(world, o.id)}, and can’t be treated from here.</p>
        )}
        {frail && (
          <p>
            {frail.tried
              ? 'Frail. The treatment attempt failed. Try bed rest or Heal Injury.'
              : 'Frail. A Healer or Cyberdoc with a medical kit can attempt treatment once per patient. It takes one travel step. The attempt is shared with street docs.'}
          </p>
        )}
        <p class="hint">
          Levels apply automatically. Each operator earns {xp.clearedSite} XP for clearing a crawl
          site and {xp.boss} XP for beating a boss. Road fights give no XP.
        </p>
      </>
    );
  };
  return (
    <section class="panel wastes-panel" aria-label="The crew">
      <h2 class="sr-only">The crew</h2>
      {world.passengers.some((p) => p.kind === 'guard') && (
        <p class="hint panel-note">{wageText(ctx, world)}</p>
      )}
      <ListDetail
        label="Aboard"
        items={crewRows(ctx, world)}
        show={props.show}
        text={(row) => {
          if (row.kind === 'operator') return operatorText(row.operator);
          if (row.kind === 'guard') return <GuardText ctx={ctx} world={world} guard={row.guard} />;
          const note = passengerNote(ctx, row.passenger);
          return (
            <>
              <p>
                HP {note.hp}/{note.maxHp} · {note.bound}
              </p>
              {parked && <p class="hint">{parked}</p>}
              <p class="hint">
                {aboard(world)} of the rig’s {rigStats(ctx, world).crew} seats are taken. Passengers
                don’t fight.
              </p>
            </>
          );
        }}
        actions={(row) => {
          if (row.kind === 'guard')
            return <GuardActions ctx={ctx} world={world} guard={row.guard} play={play} />;
          if (row.kind === 'passenger') {
            const note = passengerNote(ctx, row.passenger);
            if (parked)
              return (
                <button type="button" class="secondary" disabled>
                  Put off
                </button>
              );
            return (
              <ConfirmButton
                key={row.key}
                class="secondary"
                label={`Put off: ${note.name}`}
                confirm={note.warning}
                onConfirm={() => play((w) => putOff(ctx, w, row.passenger.id))}
              >
                Put off
              </ConfirmButton>
            );
          }
          const o = row.operator;
          const frail = frailty(o);
          return (
            <>
              {hasLevelChoices(o) && (
                <button type="button" onClick={() => setLeveling(o.id)}>
                  Spend points and picks
                </button>
              )}
              <button
                type="button"
                class="secondary"
                aria-label={`${o.name} · Sheet and inventory`}
                onClick={() => props.onCharacter(o.id)}
              >
                Sheet and inventory
              </button>
              {frail &&
                !frail.tried &&
                physicians.map((physician) => (
                  <button
                    key={physician.id}
                    type="button"
                    class="secondary"
                    disabled={elsewhere(world, o.id) !== null}
                    aria-label={`Have ${physician.name} treat ${o.name}'s Frailty`}
                    onClick={() =>
                      play((w, rng) => treatCrewFrailty(ctx, w, rng, physician.id, o.id))
                    }
                  >
                    Treat with {physician.name}
                  </button>
                ))}
            </>
          );
        }}
      />
      {leveling && (
        <LevelUpDialog
          ctx={ctx}
          world={world}
          id={leveling}
          play={play}
          onClose={() => setLeveling(null)}
        />
      )}
    </section>
  );
}
