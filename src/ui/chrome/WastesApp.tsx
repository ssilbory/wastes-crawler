import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { toPartyTurn } from '../../game/cwn/combat/ai.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { dropLostJobs, showTargets } from '../../game/cwn/jobs/progress.ts';
import { dropLostCaptives } from '../../game/cwn/wastes/captives.ts';
import { dropLostGuards } from '../../game/cwn/wastes/guards.ts';
import { dropLostProjects } from '../../game/cwn/wastes/mod-projects.ts';
import { beginFight, endFight } from '../../game/cwn/wastes/encounters.ts';
import type { SheetTab } from '../../render/sheet-rows.ts';
import { rngFromState, type Rng } from '../../rules/rng.ts';
import '../world/hex-map.css';
import '../world/map-tip.css';
import '../world/hex-terrain.css';
import '../world/hex-pixel.css';
import { BattleView } from './BattleView.tsx';
import { beginCrawlFight, endCrawlFight } from '../../game/cwn/crawl/fight.ts';
import { strikeFirst } from '../../game/cwn/crawl/raid.ts';
import { CrawlScreen } from './CrawlScreen.tsx';
import { NetScreen } from './NetScreen.tsx';
import { EndingScreen } from './EndingScreen.tsx';
import { won } from '../../game/cwn/crawl/ladder.ts';
import { ladderOf } from '../../game/cwn/wastes/setting.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { withDice } from '../../game/cwn/wastes/world.ts';
import { NewGame } from './NewWastesGame.tsx';
import { CampaignMenu } from './CampaignMenu.tsx';
import { CharacterDialog, type OpenSheet } from './CharacterDialog.tsx';
import { WastesOverland } from './WastesOverland.tsx';
import type { WastesScreen } from './WastesReadouts.tsx';
import { wastesCtx } from './data.ts';
import { useCourse } from './use-course.ts';
import type { Slot } from '../storage.ts';
import {
  loadWastesSlot,
  loadWastesWorld,
  rememberWastesSlot,
  replaceWastesSlot,
  saveWastesWorld,
} from './storage-world.ts';

const ctx = wastesCtx;

/** The campaign in a selected slot: the map, the rig, and what waits on the road. */
interface CampaignProps {
  operators: readonly Operator[];
  seed: string | null;
  slot: Slot;
  renderOperatorBuilder: (onDone: () => void) => JSX.Element;
}

export function WastesApp(props: CampaignProps) {
  const [unsaved, setUnsaved] = useState(false);
  return (
    <>
      {unsaved && (
        <p class="errors unsaved" role="alert">
          Browser storage is full or blocked. Progress is only available in this tab until a save
          succeeds.
        </p>
      )}
      <WastesCampaign {...props} onSaved={(ok) => setUnsaved(!ok)} />
    </>
  );
}

function WastesCampaign(props: CampaignProps & { onSaved: (ok: boolean) => void }) {
  const [creatingOperator, setCreatingOperator] = useState(false);
  const [refused, setRefused] = useState(false);
  const [world, setWorld] = useState<WastesWorld | null>(() => {
    const saved = loadWastesWorld(props.slot);
    if (!saved) return null;
    dropLostJobs(ctx, saved);
    dropLostProjects(ctx, saved);
    dropLostCaptives(ctx, saved);
    dropLostGuards(ctx, saved);
    showTargets(ctx, saved);
    return saved;
  });
  useEffect(() => {
    if (world) rememberWastesSlot(props.slot);
  }, [props.slot, world]);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [screen, setScreen] = useState<WastesScreen>('map');
  const fightRng = useRef<Rng | null>(null);
  const [, redraw] = useState(0);
  const [cyber, setCyber] = useState(false);
  const [sheetFor, setSheetFor] = useState<{ id: string; tab: SheetTab } | null>(null);
  const [leveling, setLeveling] = useState<{ key: string } | null>(null);
  const openSheet: OpenSheet = (id, tab = 'sheet') => setSheetFor({ id, tab });
  const onScreen = (s: WastesScreen) => {
    setMessage(null);
    setLeveling(null);
    setScreen(s);
  };
  const showLevels = (key: string) => {
    onScreen('crew');
    setLeveling({ key });
  };
  const course = useCourse(world?.map, () => onScreen('map'));

  /** Runs a world action with the world's own dice, then saves. */
  const play = (fn: (w: WastesWorld, rng: Rng) => string | null, dice?: Rng) => {
    if (!world) return;
    const { encounter, over } = world;
    const why = withDice(world, fn, dice);
    // Foes wait on the map, and so does the end of the game.
    if (world.over !== over || (world.encounter && world.encounter !== encounter)) setScreen('map');
    setMessage(typeof why === 'string' ? why : null);
    props.onSaved(saveWastesWorld(props.slot, world));
    redraw((n) => n + 1);
  };

  if (!world && props.seed === null) {
    return (
      <main class="builder chrome-list">
        <h1>Slot {props.slot}</h1>
        <p>There is no readable save in this slot.</p>
        <p>
          <a href="#/chrome/wastes">Overland saves</a>
        </p>
      </main>
    );
  }

  if (!world) {
    return (
      <>
        {refused && (
          <p class="errors" role="alert">
            Could not save slot {props.slot} without risking its unreadable save. Free some browser
            storage and try again, or pick another slot.
          </p>
        )}
        <NewGame
          ctx={ctx}
          operators={props.operators}
          seed={props.seed}
          onStart={(w) => {
            const unreadable = loadWastesSlot(props.slot).kind === 'unreadable';
            const ok = replaceWastesSlot(props.slot, w);
            // Starting anyway would let the next autosave overwrite the save with no copy kept.
            if (!ok && unreadable) return setRefused(true);
            props.onSaved(ok);
            setWorld(w);
          }}
        />
      </>
    );
  }

  const startFight = (begin: (w: WastesWorld, rng: Rng) => Battle) => {
    const rng = rngFromState(world.rng);
    const b = begin(world, rng);
    toPartyTurn(b, rng);
    fightRng.current = rng;
    setBattle(b);
  };

  const battleRng = fightRng.current;
  const here = siteHere(ctx, world);
  const town = here && here.kind !== 'crawl' && !world.encounter && !world.over ? here.name : null;
  const shown = town ? screen : screen === 'town' ? 'map' : screen;
  const finished = won(ctx, world) && !world.ladder.ended && !world.over;
  const ending = finished ? ladderOf(ctx, world).ending : null;
  const onCreate = world.over || world.encounter ? null : () => setCreatingOperator(true);
  const character = world.crew.find((o) => o.id === sheetFor?.id);
  const canNavigate = !battle && !ending && !world.crawl && !creatingOperator && !world.handover;
  const menu = (
    <CampaignMenu
      world={world}
      town={town}
      play={canNavigate ? play : null}
      onScreen={canNavigate ? onScreen : null}
      onCourse={canNavigate ? course.follow : null}
      onCreate={canNavigate ? onCreate : null}
    />
  );
  const sheet = sheetFor && character && (
    <CharacterDialog
      character={character}
      tab={sheetFor.tab}
      world={world}
      play={play}
      onClose={() => setSheetFor(null)}
      onCrew={canNavigate ? showLevels : null}
    />
  );
  const campaign = (view: JSX.Element) => (
    <>
      {menu}
      {view}
      {sheet}
    </>
  );

  if (battle && battleRng) {
    return campaign(
      <BattleView
        underground={!!world.crawl}
        title={world.encounter?.group === 'rig' ? 'Fight at the rig' : 'Fight'}
        battle={battle}
        operators={world.crew}
        rng={battleRng}
      >
        <button
          type="button"
          class="create"
          onClick={() => {
            play((w, rng) => {
              if (w.crawl) endCrawlFight(ctx, w, battle, rng);
              else endFight(ctx, w, battle, rng);
              return null;
            }, battleRng);
            fightRng.current = null;
            setBattle(null);
          }}
        >
          {world.crawl ? 'Back to the crawl' : 'Back to the road'}
        </button>
      </BattleView>,
    );
  }

  if (ending) {
    return campaign(<EndingScreen ending={ending} play={play} />);
  }

  if (world.crawl && world.net && cyber) {
    return campaign(
      <NetScreen
        ctx={ctx}
        world={world}
        play={play}
        message={message}
        onCrew={() => setCyber(false)}
      />,
    );
  }

  if (world.crawl) {
    return campaign(
      <CrawlScreen
        onCyber={() => setCyber(true)}
        ctx={ctx}
        world={world}
        play={play}
        message={message}
        onFight={(strike) =>
          startFight((w, rng) => {
            if (strike) strikeFirst(ctx, w);
            return beginCrawlFight(ctx, w, rng);
          })
        }
        onCharacter={openSheet}
      />,
    );
  }

  return campaign(
    <>
      {creatingOperator && props.renderOperatorBuilder(() => setCreatingOperator(false))}
      <div hidden={creatingOperator} class={`wastes-screen wastes-screen-${shown}`}>
        <WastesOverland
          ctx={ctx}
          world={world}
          play={play}
          message={message}
          operators={props.operators}
          screen={shown}
          town={town}
          course={course}
          onScreen={onScreen}
          onCharacter={openSheet}
          onCreate={onCreate}
          onFight={(fromRig) => startFight((w, rng) => beginFight(ctx, w, rng, fromRig))}
          leveling={leveling}
        />
      </div>
    </>,
  );
}
