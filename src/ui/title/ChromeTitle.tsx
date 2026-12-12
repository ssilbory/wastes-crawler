import { useState } from 'preact/hooks';
import { recruitStarterCrew } from '../../game/cwn/starter-crew.ts';
import { newWastesWorld } from '../../game/cwn/wastes/world.ts';
import { freshRng } from '../builder/data.ts';
import { chromeRules, cwn, starterCrew, wastesCtx } from '../chrome/data.ts';
import { loadOperators, saveOperators } from '../chrome/storage.ts';
import { lastWastesSlot, loadWastesSlot, replaceWastesSlot } from '../chrome/storage-world.ts';
import { SLOTS } from '../storage.ts';
import { StartActions } from './StartActions.tsx';

/** Chrome Wastes' title: overland saves, character creation, operators, and practice fights. */
export function ChromeTitle() {
  const [error, setError] = useState<string | null>(null);
  const last = lastWastesSlot();
  const saves = SLOTS.map(loadWastesSlot);
  const slot = last ?? SLOTS.find((n) => saves[n - 1]?.kind === 'empty') ?? 1;
  const occupied = saves[slot - 1]?.kind !== 'empty';
  const saved = last === null ? null : saves[last - 1];
  const world = saved?.kind === 'world' ? saved.world : null;
  const map = world && wastesCtx.content.maps.find((m) => m.id === world.map)?.name;
  const start = () => {
    if (!occupied && loadWastesSlot(slot).kind !== 'empty') {
      setError(`Slot ${slot} changed. Choose again to start a new campaign.`);
      return;
    }
    const magic = wastesCtx.content.magicByDefault;
    const { operators, errors } = loadOperators();
    if (errors.length > 0) {
      setError(
        `Could not start a campaign because ${errors[0]}. Your roster and save are unchanged.`,
      );
      return;
    }
    const recruited = recruitStarterCrew(cwn, chromeRules, starterCrew, operators, magic);
    const crew = recruited.roster.filter(
      (o) => recruited.crew.includes(o.id) && (magic || !o.magic),
    );
    if (crew.length === 0) {
      setError('The starter crew needs magic enabled. Choose Overland to set up the campaign.');
      return;
    }
    const campaign = newWastesWorld(wastesCtx, crew, freshRng(), magic);
    if (!saveOperators(recruited.roster) || !replaceWastesSlot(slot, campaign)) {
      setError(
        `Could not start a campaign in slot ${slot}. Check that browser storage is available.`,
      );
      return;
    }
    location.hash = `#/chrome/wastes/slot/${slot}`;
  };
  return (
    <>
      <h1>Chrome Wastes</h1>
      <p class="hint">
        Cars, drones, and chrome in the wasteland outside the city, on the Cities Without Number
        rules.
      </p>
      {error && <p role="alert">{error}</p>}
      <StartActions
        resume={
          world
            ? {
                label: 'Continue last campaign',
                detail: `Slot ${last}: ${map ?? world.map}, day ${world.day} · ${world.crew.map((o) => o.name).join(', ')}`,
                href: `#/chrome/wastes/slot/${last}`,
              }
            : null
        }
        starter={{
          label: 'New campaign with the starter crew',
          detail: `Ready-made operators and the stock rig in slot ${slot}`,
          slot,
          occupied,
          start,
        }}
        links={[
          {
            label: 'Overland',
            href: '#/chrome/wastes',
            detail: 'Save slots, world and rig setup, and save files',
          },
          {
            label: 'Character creation',
            href: '#/chrome/new',
            detail: 'Make an operator for your crew',
          },
          { label: 'Operators', href: '#/chrome', detail: 'View and manage your roster' },
          { label: 'Skirmish', href: '#/chrome/skirmish', detail: 'Set up a practice fight' },
        ]}
      />
    </>
  );
}
