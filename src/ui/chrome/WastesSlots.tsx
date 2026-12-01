import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { ConfirmButton } from '../confirm.tsx';
import { SLOTS, type Slot } from '../storage.ts';
import { ChromeTabs } from './ChromeTabs.tsx';
import { NewGame } from './NewWastesGame.tsx';
import { wastesCtx } from './data.ts';
import { loadWastesWorld, saveWastesWorld } from './storage-world.ts';

function summary(world: WastesWorld): string {
  const map = wastesCtx.content.maps.find((m) => m.id === world.map)?.name ?? world.map;
  const crew = world.over ? 'The crew is lost' : world.crew.map((o) => o.name).join(', ');
  return `${map}, day ${world.day} · ${crew}`;
}

export function WastesSlots(props: {
  operators: readonly Operator[];
  onStarterCrew: () => string[] | null;
}) {
  const [setup, setSetup] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saves, setSaves] = useState(() => SLOTS.map(loadWastesWorld));

  if (setup !== null) {
    return (
      <NewGame
        ctx={wastesCtx}
        operators={props.operators}
        seed={null}
        onStarterCrew={props.onStarterCrew}
        saveSlot={{ number: setup, replacing: saves[setup - 1] != null, error }}
        onCancel={() => {
          setError(null);
          setSetup(null);
          setSaves(SLOTS.map(loadWastesWorld));
        }}
        onStart={(world) => {
          if (saveWastesWorld(setup, world)) {
            location.hash = `#/chrome/wastes/slot/${setup}`;
          } else {
            setError(
              `Could not save slot ${setup}. Check that browser storage is available and try again.`,
            );
          }
        }}
      />
    );
  }

  return (
    <div class="builder chrome-list">
      <ChromeTabs current="overland" />
      <main>
        <h1>Overland</h1>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        {props.operators.length === 0 && (
          <p>
            Use the starter crew in a new campaign, or make your own on the Character creation tab.
          </p>
        )}
        {SLOTS.map((slot) => {
          const world = saves[slot - 1];
          const start = () => {
            setError(null);
            setSetup(slot);
          };
          return (
            <section key={slot} class="panel wastes-save-slot" aria-label={`Slot ${slot}`}>
              <h2>Slot {slot}</h2>
              <p>{world ? summary(world) : 'Empty'}</p>
              <div class="actions">
                {world && <a href={`#/chrome/wastes/slot/${slot}`}>Continue</a>}
                <ConfirmButton
                  ask={Boolean(world)}
                  confirm={`Replace slot ${slot}`}
                  onConfirm={start}
                >
                  {world ? 'Overwrite' : 'New game'}
                </ConfirmButton>
                {world && (
                  <ConfirmButton
                    confirm={`Delete slot ${slot}`}
                    onConfirm={() => {
                      setError(null);
                      if (saveWastesWorld(slot, null)) setSaves(SLOTS.map(loadWastesWorld));
                      else
                        setError(`Could not delete slot ${slot}. Browser storage is unavailable.`);
                    }}
                  >
                    Delete
                  </ConfirmButton>
                )}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
