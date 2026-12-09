import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { ConfirmButton } from '../confirm.tsx';
import { SLOTS, type Slot } from '../storage.ts';
import { CampaignFile } from './CampaignFile.tsx';
import { ChromeTabs } from './ChromeTabs.tsx';
import { NewGame } from './NewWastesGame.tsx';
import { wastesCtx } from './data.ts';
import { loadWastesSlot, replaceWastesSlot } from './storage-world.ts';

function summary(world: WastesWorld): string {
  const map = wastesCtx.content.maps.find((m) => m.id === world.map)?.name ?? world.map;
  const crew = world.over ? 'The crew is lost' : world.crew.map((o) => o.name).join(', ');
  return `${map}, day ${world.day} · ${crew}`;
}

export function WastesSlots(props: {
  operators: readonly Operator[];
  onStarterCrew: (magic: boolean) => string[] | null;
}) {
  const [setup, setSetup] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saves, setSaves] = useState(() => SLOTS.map(loadWastesSlot));

  if (setup !== null) {
    return (
      <NewGame
        ctx={wastesCtx}
        operators={props.operators}
        seed={null}
        onStarterCrew={props.onStarterCrew}
        saveSlot={{ number: setup, replacing: saves[setup - 1]?.kind !== 'empty', error }}
        onCancel={() => {
          setError(null);
          setSetup(null);
          setSaves(SLOTS.map(loadWastesSlot));
        }}
        onStart={(world) => {
          if (replaceWastesSlot(setup, world)) {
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
    <div class="builder chrome-list wastes-slots">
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
          const save = saves[slot - 1] ?? { kind: 'empty' };
          const world = save.kind === 'world' ? save.world : null;
          const taken = save.kind !== 'empty';
          const start = () => {
            setError(null);
            setSetup(slot);
          };
          return (
            <section key={slot} class="panel wastes-save-slot" aria-label={`Slot ${slot}`}>
              <h2>Slot {slot}</h2>
              <p>
                {world
                  ? summary(world)
                  : taken
                    ? 'Unreadable save. Replacing or deleting it keeps a copy aside when there is room.'
                    : 'Empty'}
              </p>
              <div class="actions">
                {world && <a href={`#/chrome/wastes/slot/${slot}`}>Continue</a>}
                <ConfirmButton ask={taken} confirm={`Replace slot ${slot}`} onConfirm={start}>
                  {taken ? 'Overwrite' : 'New game'}
                </ConfirmButton>
                {taken && (
                  <ConfirmButton
                    confirm={`Delete slot ${slot}`}
                    onConfirm={() => {
                      setError(null);
                      if (replaceWastesSlot(slot, null)) setSaves(SLOTS.map(loadWastesSlot));
                      else
                        setError(`Could not delete slot ${slot}. Browser storage is unavailable.`);
                    }}
                  >
                    Delete
                  </ConfirmButton>
                )}
              </div>
              <CampaignFile
                slot={slot}
                world={world}
                taken={taken}
                restore={(imported) => {
                  if (!replaceWastesSlot(slot, imported)) return false;
                  setSaves(SLOTS.map(loadWastesSlot));
                  return true;
                }}
              />
            </section>
          );
        })}
      </main>
    </div>
  );
}
