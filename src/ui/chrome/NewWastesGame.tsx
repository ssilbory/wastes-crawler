import type { Slot } from '../storage.ts';
import { ChromeTabs } from './ChromeTabs.tsx';
import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { newWastesWorld, type RigDesign, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import {
  builtSeats,
  checkRig,
  isStockDesign,
  stockSeats,
} from '../../game/cwn/wastes/rig-design.ts';
import { offroadHint } from '../../render/pace-view.ts';
import { quartersHint } from '../../render/quarters-view.ts';
import { RigDesigner } from './RigDesigner.tsx';
import { createRng } from '../../rules/rng.ts';
import { freshRng } from '../builder/data.ts';
import { starterCrew } from './data.ts';
import { startersFor } from '../../game/cwn/starter-crew.ts';

const starterNames = new Intl.ListFormat('en', { type: 'conjunction' });

/**
 * A new Chrome Wastes game: whether magic is on (preset by the world, fixed once started), and the
 * crew for the rig. Operators made with magic need it on (Sam's calls, Chrome Wastes magic).
 */
export function NewGame(props: {
  ctx: WastesContext;
  operators: readonly Operator[];
  seed: string | null;
  onStart: (w: WastesWorld) => void;
  saveSlot?: { number: Slot; replacing: boolean; error: string | null };
  onCancel?: () => void;
  onStarterCrew?: (magic: boolean) => string[] | null;
}) {
  const [starterError, setStarterError] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [magic, setMagic] = useState(props.ctx.content.magicByDefault);
  const [unlimited, setUnlimited] = useState(false);
  const [setting, setSetting] = useState<'wastes' | 'magic'>('wastes');
  const magicWorld = props.ctx.content.magicStart !== undefined;
  const stock = props.ctx.rules.vehicles.rig;
  const [design, setDesign] = useState<RigDesign>({
    model: stock.model,
    fittings: [...stock.fittings],
    weapons: [...stock.weapons],
  });
  // The stock rig as it stands is saved as no design at all.
  const isStock = isStockDesign(props.ctx, design);
  const limit = isStock ? stockSeats(props.ctx) : builtSeats(props.ctx, design);
  const allowed = (o: Operator) => magic || !o.magic;
  const crew = picked.filter((id) => props.operators.some((o) => o.id === id && allowed(o)));
  const team = props.operators.filter((o) => crew.includes(o.id));
  const rig = checkRig(props.ctx, design, team, unlimited);
  const lacks = [quartersHint(props.ctx, design), offroadHint(props.ctx, design)].filter(
    (l) => l !== null,
  );
  const start =
    setting === 'magic'
      ? (props.ctx.content.magicStart ?? props.ctx.content.start)
      : props.ctx.content.start;
  const startName =
    viewOf(props.ctx.content, start.map).site(start)?.name ?? 'the starting settlement';
  const spare = props.ctx.content.fuel.spareUnits;
  return (
    <div class="builder chrome-list wastes-setup">
      {props.saveSlot && <ChromeTabs current="overland" />}
      <main>
        <h1>
          {props.saveSlot ? `New campaign in slot ${props.saveSlot.number}` : 'Into the wastes'}
        </h1>
        {props.saveSlot?.replacing && <p>Rolling out replaces the existing save in this slot.</p>}
        {props.saveSlot?.error && (
          <p class="error" role="alert">
            {props.saveSlot.error}
          </p>
        )}
        <p class="hint">
          Pick a crew of up to {limit}. The rig leaves {startName} with a full tank and {spare}{' '}
          spare fuel units. Bullets and scrap are the money in the wastes.
        </p>
        {magicWorld && (
          <fieldset>
            <legend>World</legend>
            <label class="check">
              <input
                type="radio"
                name="world"
                checked={setting === 'wastes'}
                onChange={() => {
                  setSetting('wastes');
                  setMagic(props.ctx.content.magicByDefault);
                }}
              />
              The wastes: out of the city's Gate Nine
            </label>
            <label class="check">
              <input
                type="radio"
                name="world"
                checked={setting === 'magic'}
                onChange={() => {
                  setSetting('magic');
                  setMagic(true);
                }}
              />
              The magical world: out of Last Haven, beside the dead arcology, where orcs, trolls,
              dragons, and the dead walk
            </label>
          </fieldset>
        )}
        <label class="check">
          <input
            type="checkbox"
            checked={magic}
            onChange={(e) => setMagic((e.target as HTMLInputElement).checked)}
          />
          Magic: mage foes walk the wastes, and operators made with magic can join. It can't be
          changed once the game starts.
        </label>
        <fieldset>
          <legend>Crew</legend>
          {props.onStarterCrew && (
            <>
              <p class="hint">
                {`Recruit the starter crew: ${starterNames.format(
                  startersFor(starterCrew, magic).map((s) => `${s.name} (${s.role})`),
                )}.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  const ids = props.onStarterCrew?.(magic) ?? null;
                  setStarterError(ids === null);
                  if (ids) setPicked(ids);
                }}
              >
                Use the starter crew
              </button>
              {starterError && (
                <p class="error" role="alert">
                  The starter crew could not be saved to the operator roster.
                </p>
              )}
            </>
          )}
          {props.operators.map((o) => (
            <label key={o.id} class="check">
              <input
                type="checkbox"
                checked={crew.includes(o.id)}
                disabled={!allowed(o)}
                onChange={(e) =>
                  setPicked(
                    (e.target as HTMLInputElement).checked
                      ? [...crew, o.id]
                      : crew.filter((p) => p !== o.id),
                  )
                }
              />
              {o.name}
              {o.magic && (allowed(o) ? ' (magic)' : ' (magic: needs magic on)')}
            </label>
          ))}
        </fieldset>
        <RigDesigner
          ctx={props.ctx}
          crew={team}
          design={design}
          previewMods={isStock ? stock.mods : []}
          onChange={setDesign}
          unlimited={unlimited}
          onUnlimited={setUnlimited}
          factory
        />
        {!rig.stats.services.includes('tool-rack') && (
          <p class="hint">
            Fit a Tool Rack to get the rig moving again at camp after it is disabled.
          </p>
        )}
        {lacks.map((line) => (
          <p key={line} class="hint">
            {line}
          </p>
        ))}
        {crew.length > limit && (
          <p class="error" role="alert">
            That rig carries {limit}.
          </p>
        )}
      </main>
      <footer class="actions wastes-setup-actions">
        <button
          type="button"
          class="create"
          disabled={crew.length === 0 || crew.length > limit || rig.problem !== null}
          onClick={() => {
            const rng = props.seed ? createRng(props.seed) : freshRng();
            props.onStart(
              newWastesWorld(
                props.ctx,
                props.operators.filter((o) => crew.includes(o.id)),
                rng,
                magic,
                setting,
                isStock ? null : design,
                unlimited,
              ),
            );
          }}
        >
          Roll out
        </button>
        {props.onCancel && (
          <button type="button" onClick={props.onCancel}>
            Back to save slots
          </button>
        )}
      </footer>
    </div>
  );
}
