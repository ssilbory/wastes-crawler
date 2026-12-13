import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { disarmTrap, lootCache, workLock } from '../../game/cwn/crawl/act.ts';
import { here, stairsAt } from '../../game/cwn/crawl/levels.ts';
import { walkCrew } from '../../game/cwn/crawl/path.ts';
import { leaveSite, stepCrew, takeStairs, turnCrew } from '../../game/cwn/crawl/walk.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { actionForKey } from '../../game/settings.ts';
import { FACING_NAMES } from '../../render/automap-view.ts';
import { crawlNotes, crawlTarget } from '../../render/crawl-notes.ts';
import { crawlPortrait } from '../../render/encounter-portrait.ts';
import { crawlView, viewStyle } from '../../render/crawl-view.ts';
import type { PartyMove } from '../../render/dungeon-motion.ts';
import type { WalkResult } from '../../rules/grid-path.ts';
import type { Cell } from '../../rules/grid.ts';
import type { Rng } from '../../rules/rng.ts';
import { isShortcut } from '../keys.ts';
import { KeyHelp } from '../world/KeyHelp.tsx';
import { crawlKeys } from '../../render/key-help.ts';
import { PHONE, useMedia } from '../media.ts';
import { getSettings } from '../settings-store.ts';
import { play as playSound } from '../sound.ts';
import { DungeonControls } from '../world/DungeonControls.tsx';
import { DungeonView } from '../world/DungeonView.tsx';
import { PopOut } from '../world/PopOut.tsx';
import { useWalk } from '../world/useWalk.ts';
import { CrawlMap, crawlWindow, MapKey } from './CrawlMap.tsx';
import { CrewStrip } from './CrewStrip.tsx';
import { JackInPanel, networkHere } from './JackInPanel.tsx';
import { RoadLog } from './RoadLog.tsx';
import { Readouts } from './WastesReadouts.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
type Popup = 'map' | 'network' | 'log';

/** A step that sounds like the fantasy crawl's: a step when taken, a bump when blocked. */
function stepSounded(...args: Parameters<typeof stepCrew>): string | null {
  const at = args[1].crawl?.at;
  const why = stepCrew(...args);
  if (why !== null) playSound('bump');
  else if (args[1].crawl?.at !== at) playSound('step');
  return why;
}

/** Inside a crawl site on one screen: readouts, the view and minimap, the pad, and crew. */
export function CrawlScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onFight: () => void;
  onCharacter: (id: string) => void;
  onCyber: () => void;
  message: string | null;
}) {
  const { ctx, world, play } = props;
  const [popup, setPopup] = useState<Popup | null>(null);
  const close = useCallback(() => setPopup(null), []);
  // The Network popup shows the message itself, so the line behind it stays empty.
  const behind = popup === 'network' ? null : props.message;
  const h = here(ctx, world);
  const fight = h.crawl.fight;
  const scene = crawlView(h);
  const style = viewStyle(h);
  const exhibit = scene.panels.some((p) => p.furniture?.kind === `${style}-display`);
  const notes = [
    ...(exhibit && h.site.view?.entry ? [h.site.view.entry] : []),
    ...crawlNotes(ctx, h),
  ];
  const target = crawlTarget(ctx, h);
  const network = networkHere(ctx, world);
  // A dropped link picked up off a site with no network leaves the popup nothing to show.
  useEffect(() => {
    if (!network) setPopup((p) => (p === 'network' ? null : p));
  }, [network]);
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = isShortcut(e) ? actionForKey(getSettings(), e.key) : null;
      if (!action || action === 'search') return;
      e.preventDefault();
      const go = latest.current;
      if (action === 'turn-left') go((w) => turnCrew(w, 'left'));
      else if (action === 'turn-right') go((w) => turnCrew(w, 'right'));
      else if (action === 'stairs') go((w, rng) => takeStairs(ctx, w, rng));
      else {
        const way = action === 'step-left' ? 'left' : action === 'step-right' ? 'right' : action;
        go((w, rng) => stepSounded(ctx, w, rng, way));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctx]);
  // Walking to a square picked on the map, a step at a time; a stop says why on the line above the pad.
  const walk = useWalk(
    (to: Cell) => {
      let r: WalkResult = { kind: 'stopped', reason: null };
      play((w, rng) => {
        r = walkCrew(ctx, w, rng, to);
        return r.kind === 'stopped' ? r.reason : null;
      });
      return r;
    },
    (r) => {
      if (r.kind !== 'stopped') playSound('step');
    },
  );
  const phone = useMedia(PHONE);
  const move = (m: PartyMove) =>
    play((w, rng) => ('turn' in m ? turnCrew(w, m.turn) : stepSounded(ctx, w, rng, m.step)));
  const atExit = stairsAt(h, h.crawl.at) === 'out';
  const button = (label: string, fn: Parameters<Play>[0], lit = false) => (
    <button type="button" class={lit ? 'create' : undefined} onClick={() => play(fn)}>
      {label}
    </button>
  );
  const open = (p: Popup, label: string) => (
    <button type="button" aria-haspopup="dialog" onClick={() => setPopup(p)}>
      {label}
    </button>
  );
  const keyHelp = <KeyHelp rows={crawlKeys(getSettings())} />;
  const noteList = (
    <ul>
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
  return (
    <div class="world dungeon exploration wastes-exploration">
      <Readouts
        heading={`${h.site.name}: ${h.level.name}`}
        location={<span>Facing {FACING_NAMES[h.crawl.facing]}</span>}
        target={target}
        status={
          <>
            <span>{h.crawl.minutes} minutes inside</span>
            {h.crawl.alerted && <span class="hud-warn">The site is alerted</span>}
          </>
        }
      />
      <div class="world-main">
        <div class="world-left">
          <section
            class={`dungeon-main crawl-view${style ? ` ${style}-view` : ''}`}
            aria-label="Crawl view"
          >
            <DungeonView
              {...scene}
              foes={crawlPortrait(ctx, fight)}
              label={`${h.site.name} view`}
            />
            <button
              type="button"
              class="map-preview"
              aria-label="Expand crawl map"
              aria-expanded={popup === 'map'}
              onClick={() => setPopup('map')}
            >
              <CrawlMap h={h} label="Minimap" variant="mini" />
            </button>
            {notes.length > 0 && (
              <section class="crawl-notes" aria-label="Here">
                {noteList}
              </section>
            )}
          </section>
          <div class="dungeon-side">
            {fight ? (
              <div class="dungeon-controls">
                <p class="bump" aria-live="polite">
                  {behind}
                </p>
              </div>
            ) : (
              <DungeonControls bump={behind} onMove={move}>
                {button('Turn around', (w) => turnCrew(w, 'around'))}
                {button('Stairs', (w, rng) => takeStairs(ctx, w, rng))}
                {button('Loot', (w, rng) => lootCache(ctx, w, rng))}
                {button('Pick the lock', (w, rng) => workLock(ctx, w, rng, 'pick'))}
                {button('Force it', (w, rng) => workLock(ctx, w, rng, 'force'))}
                {button('Disarm', (w, rng) => disarmTrap(ctx, w, rng))}
                {network && open('network', 'Jack in')}
                {open('log', 'Road log')}
                {button('Back to the rig', (w) => leaveSite(ctx, w), atExit)}
                {keyHelp}
              </DungeonControls>
            )}
          </div>
          {fight && (
            <PopOut label="Foes" docked>
              <div class="exploration-popup crawl-encounter">
                <p>
                  <strong>{target}</strong> attack.
                </p>
                <button type="button" class="create" onClick={props.onFight}>
                  Fight
                </button>
              </div>
              <div class="actions exploration-actions" role="group" aria-label="Explore">
                {network && open('network', 'Jack in')}
                {open('log', 'Road log')}
                {keyHelp}
              </div>
            </PopOut>
          )}
          {popup === 'map' && (
            <PopOut label="Crawl map" modal onEscape={close}>
              <section class="panel dungeon-map" aria-label="Crawl map panel">
                <button type="button" onClick={close}>
                  Close map
                </button>
                <CrawlMap
                  h={h}
                  label="Crawl map"
                  onPick={
                    fight
                      ? undefined
                      : (cell) => {
                          close();
                          walk.walkTo(cell);
                        }
                  }
                  window={phone ? crawlWindow(h) : undefined}
                />
                <MapKey h={h} />
                {noteList}
              </section>
            </PopOut>
          )}
          {popup === 'network' && (
            <PopOut label="Network" modal onEscape={close}>
              <div class="exploration-popup">
                {props.message && (
                  <p class="error" role="alert">
                    {props.message}
                  </p>
                )}
                <JackInPanel ctx={ctx} world={world} play={play} onCyber={props.onCyber} />
                <button type="button" onClick={close}>
                  Close
                </button>
              </div>
            </PopOut>
          )}
          {popup === 'log' && (
            <PopOut label="Road log" modal onEscape={close}>
              <div class="exploration-popup">
                <RoadLog world={world} lines={20} />
                <button type="button" onClick={close}>
                  Close
                </button>
              </div>
            </PopOut>
          )}
        </div>
      </div>
      <CrewStrip world={world} onCharacter={props.onCharacter} />
    </div>
  );
}
