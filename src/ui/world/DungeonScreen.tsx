import { useCallback, useLayoutEffect, useState } from 'preact/hooks';
import { exitLabel, stairsHere, step, takeStairs, turnParty } from '../../game/dungeon/explore.ts';
import { levelOf } from '../../game/dungeon/levels.ts';
import { blind } from '../../game/dungeon/light.ts';
import { knownEdges } from '../../game/dungeon/secrets.ts';
import type { World } from '../../game/world/types.ts';
import { automap, automapDark, FACING_NAMES } from '../../render/automap-view.ts';
import { Automap } from './Automap.tsx';
import { automapWindow } from '../../render/automap-window.ts';
import { PHONE, useMedia } from '../media.ts';
import { dungeonView } from '../../render/dungeon-view.ts';
import { lightView } from '../../render/dungeon-light.ts';
import { DungeonView } from './DungeonView.tsx';
import { DungeonControls } from './DungeonControls.tsx';
import { encounterPortrait } from '../../render/encounter-portrait.ts';
import { motionOf, type Motion, type PartyMove as Move } from '../../render/dungeon-motion.ts';
import { data } from '../builder/data.ts';
import { PartyPanel } from './PartyPanel.tsx';
import { RevivePopOut, useReviveAsk } from './HealerPanel.tsx';
import { ScreenWindows } from './ScreenWindows.tsx';
import { SurrenderPopOut, surrenderOpen } from './SurrenderPanel.tsx';
import { LockPopOut } from './LockPopOut.tsx';
import { DeadPopOut, useDeadAsk } from './DeadAsk.tsx';
import { FreedPopOut, freedOpen } from './FreedPanel.tsx';
import type { PartyScreen } from './PartyButtons.tsx';
import { JournalPanel } from './JournalPanel.tsx';
import { PopOut } from './PopOut.tsx';
import { CampPanel } from './CampPanel.tsx';
import { EncounterPanel } from './EncounterPanel.tsx';
import { onSafeSquare } from '../../game/dungeon/time.ts';
import { search } from '../../game/dungeon/secrets.ts';
import { burrow, burrowers } from '../../game/dungeon/burrow.ts';
import { castersOf, SIGIL, sigilEscape } from '../../game/world/waygates.ts';
import { disarm, knownTrapAhead } from '../../game/dungeon/traps.ts';
import type { TownResult } from '../../game/world/services.ts';
import { lightText, turnText } from '../../render/light-view.ts';

import type { KeyAction } from '../../data/schemas/index.ts';
import { actionForKey } from '../../game/settings.ts';
import { getSettings } from '../settings-store.ts';
import { isShortcut } from '../keys.ts';
import { keyLabel } from '../../render/settings-view.ts';
import { play } from '../sound.ts';
import { nearestStairs } from '../../game/dungeon/walk.ts';
import { useWalk } from './useWalk.ts';
import { KeyHelp } from './KeyHelp.tsx';
import { dungeonKeys } from '../../render/key-help.ts';

/** What each remappable move does here; Search and the stairs are handled on their own. */
const MOVES: Record<Exclude<KeyAction, 'search' | 'stairs'>, Move> = {
  forward: { step: 'forward' },
  back: { step: 'back' },
  'turn-left': { turn: 'left' },
  'turn-right': { turn: 'right' },
  'step-left': { step: 'left' },
  'step-right': { step: 'right' },
};

/**
 * First-person exploration with a movement pad and a minimap that expands in place.
 */
export function DungeonScreen(props: {
  world: World;
  version: number;
  onChange: () => void;
  onFight: () => void;
  onLeave: () => void;
  onOpen: (screen: PartyScreen) => void;
  onExport: () => void;
  /** Back to the Overland's start screen. */
  onStart: () => void;
}) {
  const w = props.world;
  // Asks about reviving the fallen before the party moves on (Sam's call).
  const revive = useReviveAsk(w);
  const dead = useDeadAsk(w);
  const deadOpen = dead.offer !== null && !revive.open && !surrenderOpen(w);
  const s = w.dungeon as NonNullable<World['dungeon']>;
  const [mapOpen, setMapOpen] = useState(false);
  const [campOpen, setCampOpen] = useState(false);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const closeCamp = useCallback(() => setCampOpen(false), []);
  const [bump, setBump] = useState<string | null>(null);
  // The view's motion after each move, numbered so the same motion twice plays twice.
  const [motion, setMotion] = useState<{ kind: Motion; n: number } | null>(null);
  const move = (m: Move) => {
    if (!w.dungeon) return;
    const r = 'step' in m ? step(w, data, m.step) : turnParty(w, data, m.turn);
    setBump(r.ok ? null : r.reason);
    if ('step' in m) play(r.ok ? 'step' : 'bump');
    setMotion({ kind: motionOf(m, r.ok), n: (motion?.n ?? 0) + 1 });
    props.onChange();
  };
  // Re-listened in the same commit as each render, so keys pressed between renders aren't lost.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Keys come from the settings (docs/plan.md, Phase 11: key remapping).
      const action = isShortcut(e) ? actionForKey(getSettings(), e.key) : null;
      if (!action) return;
      e.preventDefault();
      if (action === 'stairs') {
        if (stairsLabel && !w.encounter) climb();
      } else if (action === 'search') act(() => search(w, data));
      else move(MOVES[action]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const climb = () => {
    takeStairs(w, data);
    setBump(null);
    props.onChange();
  };
  /** The keys bound to an action, for screen readers, as aria-keyshortcuts names them. */
  const keysFor = (action: KeyAction) =>
    getSettings()
      .keys[action].map((k) => (k === ' ' ? 'Space' : keyLabel(k)))
      .join(' ') || undefined;
  /** Runs an action and shows why it was refused, if it was. */
  const act = (action: () => TownResult) => {
    const r = action();
    setBump(r.ok ? null : r.reason);
    props.onChange();
  };
  // Walking to a square: each step plays as a step forward; a stop says why, if it needs saying.
  const walk = useWalk(w, (r) => {
    if (r.kind === 'stopped') setBump(r.reason);
    else {
      setBump(null);
      play('step');
      setMotion({ kind: motionOf({ step: 'forward' }, true), n: (motion?.n ?? 0) + 1 });
    }
    props.onChange();
  });
  const stairsAway = !w.encounter && !walk.walking ? nearestStairs(w, data) : null;
  const trap = knownTrapAhead(w, data);
  const { level } = levelOf(data, s.dungeon, s.level);
  const stairs = stairsHere(w, data);
  const map = automap(w, data);
  // On a phone the map follows the party, so its squares stay big enough to tap.
  const phone = useMedia(PHONE);
  const dark = automapDark(w, data);
  const canCamp = !w.encounter && !revive.open && !surrenderOpen(w) && onSafeSquare(w, data);
  const edge = blind(w, data) ? null : knownEdges(w, data)(s.at, s.facing);
  const target = w.encounter
    ? 'Encounter'
    : (trap?.name ??
      (edge === 'door'
        ? 'Door ahead'
        : edge === 'open'
          ? 'Passage ahead'
          : edge
            ? 'Wall ahead'
            : 'Unknown'));
  const stairsLabel = !stairs
    ? null
    : 'surface' in stairs.to
      ? exitLabel(data, s.dungeon)
      : `Take the stairs to ${levelOf(data, s.dungeon, stairs.to.level).level.name}`;
  return (
    <div class="world dungeon exploration">
      <header class="world-bar exploration-readouts">
        <div>
          <small>Location</small>
          <strong>
            {level.name}, facing {FACING_NAMES[s.facing]}
          </strong>
        </div>
        <div>
          <small>Target</small>
          <strong>{target}</strong>
        </div>
        <div>
          <small>Status</small>
          <span>{lightText(w, data)}</span>
          <span>
            {turnText(w)} · Rations: {w.rations ? `d${w.rations}` : 'none'}
          </span>
        </div>
      </header>
      <div class="world-main">
        <div class="world-left">
          <div class="dungeon-main">
            <DungeonView
              motion={motion?.kind ?? null}
              moves={motion?.n ?? 0}
              foes={w.encounter ? encounterPortrait(data, w.encounter.enemies) : []}
              panels={dungeonView(w, data)}
              light={lightView(w, data)}
              label="Dungeon view"
            />
            {map && (
              <button
                type="button"
                class="map-preview"
                aria-label="Expand dungeon map"
                aria-expanded={mapOpen && !w.encounter}
                onClick={() => setMapOpen(true)}
              >
                {dark ? (
                  'Map dark'
                ) : (
                  <Automap map={map} label="Minimap" window={automapWindow(map, s.at)} linesOnly />
                )}
              </button>
            )}
          </div>
          <div class="dungeon-side">
            <DungeonControls bump={bump} onMove={move}>
              {/*
                The way to another level and a known trap ahead come first, above the rest of the
                options (Sam's calls).
              */}
              {stairsLabel && !w.encounter && (
                <button type="button" aria-keyshortcuts={keysFor('stairs')} onClick={climb}>
                  {stairsLabel}
                </button>
              )}
              {trap && !w.encounter && (
                <>
                  <button type="button" onClick={() => act(() => disarm(w, data))}>
                    Disarm the {trap.name} (1 turn)
                  </button>
                  <button type="button" onClick={() => act(() => step(w, data, 'forward', true))}>
                    Step onto the {trap.name}
                  </button>
                </>
              )}
              {stairsAway && (
                <button type="button" onClick={() => walk.walkTo(stairsAway)}>
                  Walk to the stairs
                </button>
              )}
              {!w.encounter && (
                <>
                  <button type="button" onClick={() => act(() => search(w, data))}>
                    Search (1 turn)
                  </button>
                  {burrowers(w).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => act(() => burrow(w, data, m.id))}
                    >
                      {m.character.name}: dig through the wall ahead (1 turn)
                    </button>
                  ))}
                  {castersOf(w, SIGIL).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => act(() => sigilEscape(w, data, m.id))}
                    >
                      {m.character.name}: escape to the surface with the Ochre Sigil
                    </button>
                  ))}
                </>
              )}
              {canCamp && (
                <button type="button" onClick={() => setCampOpen(true)}>
                  Camp
                </button>
              )}
              <JournalPanel world={w} compact />
              <KeyHelp rows={dungeonKeys(getSettings())} />
            </DungeonControls>
          </div>
          {map && mapOpen && !w.encounter && (
            <PopOut label="Dungeon map" modal onEscape={closeMap}>
              <section class="panel dungeon-map" aria-label="Automap">
                <button type="button" onClick={closeMap}>
                  Close map
                </button>
                {dark ? (
                  <p class="automap-dark" role="img" aria-label={`Map of ${level.name}`}>
                    Too dark to read the map
                  </p>
                ) : (
                  <Automap
                    map={map}
                    label={`Map of ${level.name}`}
                    onPick={(cell) => {
                      closeMap();
                      walk.walkTo(cell);
                    }}
                    window={phone ? automapWindow(map, s.at) : undefined}
                  />
                )}
              </section>
            </PopOut>
          )}
          {canCamp && campOpen && (
            <PopOut label="Camp" modal onEscape={closeCamp}>
              <div class="exploration-popup">
                <CampPanel
                  world={w}
                  onChange={() => {
                    closeCamp();
                    props.onChange();
                  }}
                />
                <button type="button" onClick={closeCamp}>
                  Close
                </button>
              </div>
            </PopOut>
          )}
          {w.encounter && (
            <PopOut label="Encounter">
              <EncounterPanel
                world={w}
                onFight={props.onFight}
                onLeave={props.onLeave}
                onChange={props.onChange}
              />
            </PopOut>
          )}
          {revive.open && (
            <RevivePopOut world={w} onChange={props.onChange} onLeave={revive.dismiss} />
          )}
          {!revive.open && surrenderOpen(w) && (
            <SurrenderPopOut world={w} onChange={props.onChange} />
          )}
          {deadOpen && <DeadPopOut world={w} ask={dead} onChange={props.onChange} />}
          {freedOpen(w) && !revive.open && !surrenderOpen(w) && !deadOpen && (
            <FreedPopOut world={w} onChange={props.onChange} />
          )}
          <LockPopOut
            world={w}
            hidden={revive.open || surrenderOpen(w) || deadOpen}
            onChange={props.onChange}
          />
          {/* Everything but the camp is a window from the ☰ menu (Sam's call). */}
          <ScreenWindows
            world={w}
            screen="dungeon"
            inTown={false}
            reviving={revive.open}
            onChange={props.onChange}
            onExport={props.onExport}
            onOpen={props.onOpen}
            onStart={props.onStart}
          />
        </div>
      </div>
      <footer class="exploration-party">
        <PartyPanel members={w.members} strip />
      </footer>
    </div>
  );
}
