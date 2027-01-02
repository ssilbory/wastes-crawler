import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { here, stairsAt } from '../../game/cwn/crawl/levels.ts';
import { slipPast } from '../../game/cwn/crawl/raid.ts';
import { walkCrew } from '../../game/cwn/crawl/path.ts';
import { stepCrew, takeStairs, turnCrew } from '../../game/cwn/crawl/walk.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { actionForKey } from '../../game/settings.ts';
import { FACING_NAMES } from '../../render/automap-view.ts';
import { alertLine, crawlNotes, crawlTarget } from '../../render/crawl-notes.ts';
import { crawlPortrait } from '../../render/encounter-portrait.ts';
import { crawlView, viewStyle } from '../../render/crawl-view.ts';
import type { PartyMove } from '../../render/dungeon-motion.ts';
import type { WalkResult } from '../../rules/grid-path.ts';
import type { Cell } from '../../rules/grid.ts';
import type { Rng } from '../../rules/rng.ts';
import { isShortcut } from '../keys.ts';
import { KeyHelp } from '../world/KeyHelp.tsx';
import { crawlKeys } from '../../render/key-help.ts';
import { getSettings } from '../settings-store.ts';
import { play as playSound } from '../sound.ts';
import { DungeonControls } from '../world/DungeonControls.tsx';
import { DungeonView } from '../world/DungeonView.tsx';
import { Pages } from '../Pages.tsx';
import '../paged-card.css';
import { PopOut } from '../world/PopOut.tsx';
import { useWalk } from '../world/useWalk.ts';
import { CampaignWindowPopup } from './CampaignWindows.tsx';
import { CrawlActions, type CrawlPopup } from './CrawlActions.tsx';
import { CrawlMap } from './CrawlMap.tsx';
import { CrawlPopups } from './CrawlPopups.tsx';
import { CrewStrip } from './CrewStrip.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { networkHere } from './JackInPanel.tsx';
import { NoteBox } from './NoteBox.tsx';
import { Readouts } from './WastesReadouts.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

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
  /** Starts the fight, first striking foes who haven't seen the party if told to. */
  onFight: (strike?: boolean) => void;
  onCharacter: OpenSheet;
  onCyber: () => void;
  message: string | null;
}) {
  const { ctx, world, play } = props;
  const [popup, setPopup] = useState<CrawlPopup | null>(null);
  const close = useCallback(() => setPopup(null), []);
  // The Network popup shows the message itself, so the line behind it stays empty.
  const behind = popup === 'network' ? null : props.message;
  const h = here(ctx, world);
  const fight = h.crawl.fight;
  const unseen = fight?.raid?.sneaked === true;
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
  const few = onPhone(useFightLayout());
  const move = (m: PartyMove) =>
    play((w, rng) => ('turn' in m ? turnCrew(w, m.turn) : stepSounded(ctx, w, rng, m.step)));
  const atExit = stairsAt(h, h.crawl.at) === 'out';
  const actions = (
    <CrawlActions
      ctx={ctx}
      world={world}
      play={play}
      onOpen={setPopup}
      network={network}
      atExit={atExit}
      few={few}
    />
  );
  const keyHelp = <KeyHelp rows={crawlKeys(getSettings())} />;
  return (
    <div class="world dungeon exploration wastes-exploration">
      <Readouts
        heading={`${h.site.name}: ${h.level.name}`}
        location={<span>Facing {FACING_NAMES[h.crawl.facing]}</span>}
        target={target}
        status={
          <>
            <span>{h.crawl.minutes} minutes inside</span>
            <span class="readout-alert hud-warn">
              {h.crawl.raid ? alertLine(h) : h.crawl.alerted && 'The site is alerted'}
            </span>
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
              <NoteBox
                class="crawl-notes"
                label="Here"
                lines={notes}
                onMore={() => setPopup('notes')}
              />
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
                {actions}
                {keyHelp}
              </DungeonControls>
            )}
          </div>
          {fight && (
            <PopOut label="Foes" docked>
              <div class="paged-card">
                <Pages
                  label="Who attacks"
                  foot={
                    <div class="actions exploration-actions" role="group" aria-label="Explore">
                      {unseen ? (
                        <>
                          <button type="button" class="create" onClick={() => props.onFight(true)}>
                            Strike first
                          </button>
                          <button type="button" onClick={() => play((w) => slipPast(w))}>
                            Let them pass
                          </button>
                        </>
                      ) : (
                        <button type="button" class="create" onClick={() => props.onFight()}>
                          Fight
                        </button>
                      )}
                      {network && (
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => setPopup('network')}
                        >
                          Jack in
                        </button>
                      )}
                      <button type="button" aria-haspopup="dialog" onClick={() => setPopup('log')}>
                        Road log
                      </button>
                      {keyHelp}
                    </div>
                  }
                >
                  <p>
                    <strong>{target}</strong> {unseen ? 'haven’t seen the party.' : 'attack.'}
                  </p>
                </Pages>
              </div>
            </PopOut>
          )}
          <CrawlPopups
            open={popup}
            onOpen={setPopup}
            onClose={close}
            ctx={ctx}
            world={world}
            h={h}
            play={play}
            notes={notes}
            network={network}
            atExit={atExit}
            message={props.message}
            onWalk={fight ? null : walk.walkTo}
            onCyber={props.onCyber}
          />
        </div>
      </div>
      <CrewStrip ctx={ctx} world={world} onCharacter={props.onCharacter} />
      {popup === 'log' && <CampaignWindowPopup window="Road log" world={world} onClose={close} />}
    </div>
  );
}
