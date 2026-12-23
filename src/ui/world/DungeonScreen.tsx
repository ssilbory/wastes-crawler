import { useCallback, useLayoutEffect, useState } from 'preact/hooks';
import { exitLabel, stairsHere, step, takeStairs, turnParty } from '../../game/dungeon/explore.ts';
import { levelOf } from '../../game/dungeon/levels.ts';
import type { World } from '../../game/world/types.ts';
import { automap, automapDark } from '../../render/automap-view.ts';
import { DungeonMapPopOut, DungeonMinimap } from './DungeonMap.tsx';
import { DungeonReadouts } from './DungeonReadouts.tsx';
import { styledView } from '../../render/style-view.ts';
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
import { DeadPopOut, useDeadAsk } from './DeadAsk.tsx';
import { ChoicePopOuts, ladenOpen } from './LadenPopOut.tsx';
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
import { actionForKey } from '../../game/settings.ts';
import { getSettings } from '../settings-store.ts';
import { isShortcut } from '../keys.ts';
import { keysFor, MOVES } from './dungeon-keys.ts';
import { play } from '../sound.ts';
import { nearestStairs, walkPath, walkStep } from '../../game/dungeon/walk.ts';
import { useWalk } from './useWalk.ts';
import { workResult } from './work-result.ts';
import { KeyHelp } from './KeyHelp.tsx';
import { dungeonKeys } from '../../render/key-help.ts';

/**
 * First-person exploration with a movement pad and a minimap that expands in place.
 */
export function DungeonScreen(props: {
  world: World;
  version: number;
  onChange: () => void;
  onFight: () => void;
  onLeave: () => void;
  onOpen: (screen: PartyScreen, memberId?: string) => void;
  onExport: () => void;
  /** Back to the Overland's start screen. */
  onStart: () => void;
}) {
  const w = props.world;
  // Asks about reviving the fallen before the party moves on (Sam's call).
  const revive = useReviveAsk(w);
  const dead = useDeadAsk(w);
  const deadOpen = dead.offer !== null && !revive.open && !surrenderOpen(w);
  const blocked = revive.open || surrenderOpen(w) || deadOpen;
  const s = w.dungeon as NonNullable<World['dungeon']>;
  const [mapOpen, setMapOpen] = useState(false);
  const [campOpen, setCampOpen] = useState(false);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const closeCamp = useCallback(() => setCampOpen(false), []);
  const [bump, setBump] = useState<string | { result: string } | null>(null);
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
  /** Runs an action and shows why it was refused, if it was. */
  const act = (action: () => TownResult, report?: 'check' | 'step') => {
    const start = w.log.length;
    const r = action();
    const result = r.ok && report && workResult(w.log, start, report);
    setBump(!r.ok ? r.reason : result ? { result } : null);
    props.onChange();
  };
  // Walking to a square: each step plays as a step forward; a stop says why, if it needs saying.
  const walk = useWalk(
    (to) => walkStep(w, data, to),
    (r) => {
      if (r.kind === 'stopped') setBump(r.reason);
      else {
        setBump(null);
        play('step');
        setMotion({ kind: motionOf({ step: 'forward' }, true), n: (motion?.n ?? 0) + 1 });
      }
      props.onChange();
    },
  );
  const stairsAway = !w.encounter && !walk.walking ? nearestStairs(w, data) : null;
  const trap = knownTrapAhead(w, data);
  const { level } = levelOf(data, s.dungeon, s.level);
  const stairs = stairsHere(w, data);
  const map = automap(w, data);
  const dark = automapDark(w, data);
  const canCamp =
    !w.encounter && !revive.open && !surrenderOpen(w) && !ladenOpen(w) && onSafeSquare(w, data);
  // Lit on the way out, as Chrome's Back to the rig is (Sam's call, 2026-12-09).
  const onExit = stairs !== undefined && 'surface' in stairs.to;
  const stairsLabel = !stairs
    ? null
    : 'surface' in stairs.to
      ? exitLabel(data, s.dungeon)
      : `Take the stairs to ${levelOf(data, s.dungeon, stairs.to.level).level.name}`;
  const light = lightView(w, data);
  const foes = w.encounter && light ? encounterPortrait(data, w.encounter.enemies) : [];
  const tools = (
    <>
      <JournalPanel world={w} compact />
      <KeyHelp rows={dungeonKeys(getSettings())} />
    </>
  );
  return (
    <div class="world dungeon exploration">
      <DungeonReadouts world={w} trap={trap?.name ?? null} />
      <div class="world-main">
        <div class="world-left">
          <div class="dungeon-main">
            <DungeonView
              motion={motion?.kind ?? null}
              moves={motion?.n ?? 0}
              foes={foes}
              panels={styledView(w, data)}
              light={light}
              label="Dungeon view"
            />
            {map && (
              <DungeonMinimap
                map={map}
                at={s.at}
                dark={dark}
                open={mapOpen && !w.encounter}
                onOpen={() => setMapOpen(true)}
              />
            )}
          </div>
          <div class="dungeon-side">
            <DungeonControls bump={bump} onMove={move}>
              {/*
                The way to another level and a known trap ahead come first, above the rest of the
                options (Sam's calls).
              */}
              {stairsLabel && !w.encounter && (
                <button
                  type="button"
                  class={onExit ? 'create' : undefined}
                  aria-keyshortcuts={keysFor('stairs')}
                  onClick={climb}
                >
                  {stairsLabel}
                </button>
              )}
              {trap && !w.encounter && (
                <>
                  <button type="button" onClick={() => act(() => disarm(w, data), 'check')}>
                    Disarm the {trap.name} (1 turn)
                  </button>
                  <button
                    type="button"
                    onClick={() => act(() => step(w, data, 'forward', true), 'step')}
                  >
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
              {!w.encounter && tools}
            </DungeonControls>
          </div>
          {map && mapOpen && !w.encounter && (
            <DungeonMapPopOut
              map={map}
              levelName={level.name}
              at={s.at}
              dark={dark}
              onClose={closeMap}
              distance={(cell) => walkPath(w, data, cell)?.length ?? Infinity}
              onPick={walk.walkTo}
            />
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
            <PopOut label="Encounter" docked>
              <EncounterPanel
                tools={tools}
                behind={light ? w.encounter.enemies.flat().length - foes.length : 0}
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
          <ChoicePopOuts
            world={w}
            blocked={blocked}
            onChange={props.onChange}
            onReport={(result) => setBump({ result })}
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
        <PartyPanel members={w.members} strip onMember={(id) => props.onOpen('character', id)} />
      </footer>
    </div>
  );
}
