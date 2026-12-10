import { useEffect, useState } from 'preact/hooks';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import { ConfirmButton } from '../confirm.tsx';
import '../builder/builder.css';
import '../builder/wizard.css';
import './chrome.css';
import './crawl-map.css';
import './combat-art.css';
import './wastes-exploration.css';
import {
  backgroundName,
  chromeRules,
  cwn,
  dollars,
  edgeName,
  focusName,
  starterCrew,
} from './data.ts';
import { OperatorBuilder } from './OperatorBuilder.tsx';
import { SkirmishApp } from './SkirmishApp.tsx';
import { SLOTS, type Slot } from '../storage.ts';
import { ChromeTabs } from './ChromeTabs.tsx';
import { WastesSlots } from './WastesSlots.tsx';
import { WastesApp } from './WastesApp.tsx';
import { vehicleLine } from './VehiclesStep.tsx';
import { fittingsOf, vehicleStats } from '../../game/cwn/vehicles.ts';
import { modsOf } from '../../game/cwn/vehicle-mods.ts';
import { OperatorSheet, type SheetView } from './OperatorSheet.tsx';
import { loadOperators, saveOperators } from './storage.ts';
import { recruitStarterCrew } from '../../game/cwn/starter-crew.ts';
import { operatorSheet } from '../../game/cwn/sheet.ts';

const rigStats = vehicleStats(cwn, chromeRules.vehicles, chromeRules.vehicles.rig);
const factoryMods = chromeRules.vehicles.rig.mods.map(
  (id) => modsOf(cwn, chromeRules.vehicles).find((m) => m.id === id)?.name ?? id,
);

type View =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'skirmish'; seed: string | null }
  | { kind: 'slots' }
  | { kind: 'wastes'; slot: Slot; seed: string | null }
  | { kind: 'sheet'; id: string };

/** `#/chrome` lists operators, `#/chrome/new` makes one, `#/chrome/sheet/<id>` shows one. */
function viewOf(hash: string): View {
  if (hash === '#/chrome/new') return { kind: 'new' };
  const skirmish = /^#\/chrome\/skirmish(?:\/seed\/([\w-]+))?$/.exec(hash);
  if (skirmish) return { kind: 'skirmish', seed: skirmish[1] ?? null };
  if (hash === '#/chrome/wastes') return { kind: 'slots' };
  const slot = SLOTS.find((n) => hash === `#/chrome/wastes/slot/${n}`);
  if (slot !== undefined) return { kind: 'wastes', slot, seed: null };
  const game = /^#\/chrome\/wastes\/seed\/([\w-]+)$/.exec(hash);
  if (game) return { kind: 'wastes', slot: 1, seed: game[1] ?? null };
  const sheet = /^#\/chrome\/sheet\/([a-z0-9-]+)$/.exec(hash);
  return sheet?.[1] ? { kind: 'sheet', id: sheet[1] } : { kind: 'list' };
}

const go = (hash: string) => {
  location.hash = hash;
};

function sheetOf(o: Operator): SheetView {
  const sheet = operatorSheet(cwn, chromeRules, o);
  return {
    name: o.name,
    magic: o.magic,
    background: o.background,
    scores: sheet.scores,
    modifiers: sheet.modifiers,
    skills: o.skills,
    edges: o.edges,
    foci: o.foci,
    hp: `${o.hp} / ${o.maxHp}`,
    numbers: sheet.numbers,
    worn: o.worn,
    inventory: o.inventory,
    cash: o.cash,
    cyberIds: o.cyber.map((c) => c.id),
    programs: o.programs.map((p) => p.id),
    spells: o.spells,
    prepared: o.prepared,
    arts: o.arts,
    darkArts: sheet.arts?.dark ?? [],
    syndromes: o.syndromes,
    cyber: sheet.cyber,
    alienation: o.alienation,
    drones: sheet.drones,
    vehicles: sheet.vehicles,
  };
}

/** Chrome Wastes: operators on the Cities Without Number rules (docs/decisions/0005-chrome-wastes.md). */
export function ChromeApp() {
  const [view, setView] = useState<View>(() => viewOf(location.hash));
  useEffect(() => {
    const onHash = () => setView(viewOf(location.hash));
    addEventListener('hashchange', onHash);
    // The address may have changed between the first render and this listener (a race the
    // title's New game button hit): read it again now.
    onHash();
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const [loaded, setLoaded] = useState(loadOperators);
  const [status, setStatus] = useState<string | null>(null);
  const { operators } = loaded;

  const store = (next: Operator[], message: string): boolean => {
    if (!saveOperators(next)) return false;
    setLoaded({ operators: next, errors: loaded.errors });
    setStatus(message);
    return true;
  };

  const operatorBuilder = (onDone: () => void, inCampaign = false) => (
    <OperatorBuilder
      taken={operators.map((o) => o.id)}
      inCampaign={inCampaign}
      onSave={(o) => {
        if (!store([...operators, o], `${o.name} joined the crew.`)) return false;
        onDone();
        return true;
      }}
      onCancel={onDone}
    />
  );

  if (view.kind === 'new') return operatorBuilder(() => go('#/chrome'));
  if (view.kind === 'skirmish') return <SkirmishApp operators={operators} seed={view.seed} />;
  if (view.kind === 'slots')
    return (
      <WastesSlots
        operators={operators}
        onStarterCrew={(magic) => {
          const recruited = recruitStarterCrew(cwn, chromeRules, starterCrew, operators, magic);
          return store(recruited.roster, 'The starter crew joined the roster.')
            ? recruited.crew
            : null;
        }}
      />
    );
  if (view.kind === 'wastes')
    return (
      <WastesApp
        key={location.hash}
        operators={operators}
        seed={view.seed}
        slot={view.slot}
        renderOperatorBuilder={(onDone) => operatorBuilder(onDone, true)}
      />
    );
  const shown = view.kind === 'sheet' ? operators.find((o) => o.id === view.id) : undefined;
  return (
    <div class="builder chrome-list">
      <ChromeTabs current="operators" />
      <main>
        <h1>Chrome Wastes: operators</h1>
        <p class="hint">
          The characters your crews are made from, on the Cities Without Number rules. Make as many
          as you like; pick up to the rig's crew of them when you roll out.
        </p>
        {status && <p role="status">{status}</p>}
        {loaded.errors.map((e) => (
          <p key={e} class="error">
            {e}
          </p>
        ))}
        <div class="actions">
          {operators.length > 0 && (
            <button type="button" onClick={() => go('#/chrome/skirmish')}>
              Skirmish
            </button>
          )}
        </div>
        {operators.length === 0 ? (
          <p class="empty-roster">No operators yet.</p>
        ) : (
          <ul class="character-list">
            {operators.map((o) => (
              <li key={o.id} class="character-row">
                <span>
                  <strong>{o.name}</strong> — {backgroundName(o.background)};{' '}
                  {o.edges.map(edgeName).join(', ')};{' '}
                  {o.foci.map((f) => focusName(f.id)).join(', ')}
                </span>
                <span class="row-actions">
                  <a href={`#/chrome/sheet/${o.id}`}>Sheet</a>
                  <ConfirmButton
                    ask
                    confirm={`Delete ${o.name}`}
                    onConfirm={() => {
                      if (
                        !store(
                          operators.filter((x) => x.id !== o.id),
                          `${o.name} was deleted.`,
                        )
                      ) {
                        setStatus('Browser storage is unavailable, so nothing was deleted.');
                      } else go('#/chrome');
                    }}
                  >
                    Delete
                  </ConfirmButton>
                </span>
              </li>
            ))}
          </ul>
        )}
        {shown && <OperatorSheet view={sheetOf(shown)} />}
        <section class="sheet" aria-label="The rig">
          <h2>{chromeRules.vehicles.rig.name}</h2>
          <p>
            Every crew's home base on the road. The stock rig is a {rigStats.name} with{' '}
            {chromeRules.vehicles.rig.fittings
              .map((f) => fittingsOf(cwn, chromeRules.vehicles).find((x) => x.id === f)?.name ?? f)
              .join(', ')}
            {factoryMods.length > 0 &&
              `, and factory-fitted ${factoryMods.join(', ')} that need no upkeep`}
            .
          </p>
          <p>
            {vehicleLine(rigStats)} · {rigStats.tankDays} day{rigStats.tankDays === 1 ? '' : 's'} of
            driving on a tank
          </p>
          <p class="hint">
            Or build your own when you roll out: a car, truck, APC, or GEV with its fittings and
            guns, on {dollars(chromeRules.vehicles.rigBudget.dollars)} plus whatever the crew chips
            in.
          </p>
        </section>
      </main>
    </div>
  );
}
