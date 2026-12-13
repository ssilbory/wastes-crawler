import type { JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { toPartyTurn } from '../../game/cwn/combat/ai.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { revealContractSource } from '../../game/cwn/wastes/contract.ts';
import { beginFight, endFight } from '../../game/cwn/wastes/encounters.ts';
import { rngFromState, type Rng } from '../../rules/rng.ts';
import '../world/hex-map.css';
import '../world/map-tip.css';
import '../world/hex-terrain.css';
import '../world/hex-pixel.css';
import { BattleView } from './BattleView.tsx';
import { beginCrawlFight, endCrawlFight } from '../../game/cwn/crawl/fight.ts';
import { CrawlScreen } from './CrawlScreen.tsx';
import { NetScreen } from './NetScreen.tsx';
import { EndingScreen } from './LadderPanels.tsx';
import { LevelUpPrompt } from './LevelUpDialog.tsx';
import { hasLevelChoices, levelProgress } from './level-progress.ts';
import { won } from '../../game/cwn/crawl/ladder.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { withDice } from '../../game/cwn/wastes/world.ts';
import { NewGame } from './NewWastesGame.tsx';
import { CampaignMenu } from './CampaignMenu.tsx';
import { CrewScreen } from './CrewScreen.tsx';
import { CrewInventory } from './CrewInventory.tsx';
import { TownScreen } from './TownScreen.tsx';
import { WastesHud } from './WastesHud.tsx';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';
import { WastesMapScreen } from './WastesMapScreen.tsx';
import { OperatorSheet, sheetOf } from './OperatorSheet.tsx';
import { SheetDialog } from '../world/SheetDialog.tsx';
import { wastesCtx } from './data.ts';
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
    if (saved) revealContractSource(ctx.content, saved);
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
  const [characterId, setCharacterId] = useState<string | null>(null);
  const closeCharacter = useCallback(() => setCharacterId(null), []);

  /** Runs a world action with the world's own dice, then saves. */
  const play = (fn: (w: WastesWorld, rng: Rng) => string | null, dice?: Rng) => {
    if (!world) return;
    const why = withDice(world, fn, dice);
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
  const ending = won(ctx, world) && !world.ladder.ended && !world.over;
  const onScreen = (s: WastesScreen) => {
    setMessage(null);
    setScreen(s);
  };
  const onCreate = world.over || world.encounter ? null : () => setCreatingOperator(true);
  const character = world.crew.find((o) => o.id === characterId);
  const inventory = character && <CrewInventory operator={character} world={world} play={play} />;
  const canNavigate = !battle && !ending && !world.crawl && !creatingOperator;
  const menu = (
    <>
      <CampaignMenu
        world={world}
        town={town}
        onScreen={canNavigate ? onScreen : null}
        onCreate={canNavigate ? onCreate : null}
      />
      {canNavigate && <LevelUpPrompt ctx={ctx} world={world} play={play} message={message} />}
    </>
  );
  function campaign(view: JSX.Element) {
    return (
      <>
        {menu}
        {view}
        {character && (
          <SheetDialog title="Characters" onClose={closeCharacter}>
            <OperatorSheet view={sheetOf(character)} inventory={inventory}>
              <p>{levelProgress(character)}</p>
              {canNavigate ? (
                <button
                  type="button"
                  onClick={() => {
                    closeCharacter();
                    onScreen('crew');
                    // The sheet's opener may disappear when we switch screens.
                    requestAnimationFrame(() => {
                      const picks = document.getElementById(`crew-level-${character.id}`);
                      (picks ?? document.getElementById('crew-levels'))?.focus();
                    });
                  }}
                >
                  {hasLevelChoices(character)
                    ? 'Spend level-up points and picks'
                    : 'View level ups'}
                </button>
              ) : (
                <p class="hint">Return to the rig to manage level ups under Crew and rig.</p>
              )}
            </OperatorSheet>
          </SheetDialog>
        )}
      </>
    );
  }

  if (battle && battleRng) {
    return campaign(
      <BattleView title="Fight" battle={battle} rng={battleRng}>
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
    return campaign(<EndingScreen ctx={ctx} play={play} />);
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
        onFight={() => startFight((w, rng) => beginCrawlFight(ctx, w, rng))}
        onCharacter={setCharacterId}
      />,
    );
  }

  return campaign(
    <>
      {creatingOperator && props.renderOperatorBuilder(() => setCreatingOperator(false))}
      <div hidden={creatingOperator} class={`wastes-screen wastes-screen-${shown}`}>
        {shown !== 'map' && (
          <WastesHud
            ctx={ctx}
            world={world}
            screen={shown}
            town={town}
            onCreateOperator={onCreate}
            onScreen={onScreen}
          />
        )}
        {shown === 'map' && (
          <WastesMapScreen
            key={world.map}
            ctx={ctx}
            world={world}
            play={play}
            message={message}
            tabs={
              <WastesTabs
                crew={world.crew}
                screen={shown}
                town={town}
                onCreateOperator={onCreate}
                onScreen={onScreen}
              />
            }
            onFight={(fromRig) => startFight((w, rng) => beginFight(ctx, w, rng, fromRig))}
            onCharacter={setCharacterId}
            onTown={town ? () => setScreen('town') : null}
          />
        )}
        {shown === 'town' && (
          <TownScreen
            ctx={ctx}
            world={world}
            play={play}
            message={message}
            operators={props.operators}
            onCharacter={setCharacterId}
          />
        )}
        {shown === 'crew' && (
          <CrewScreen
            ctx={ctx}
            world={world}
            play={play}
            message={message}
            onCharacter={setCharacterId}
          />
        )}
      </div>
    </>,
  );
}
