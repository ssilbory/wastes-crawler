import { useRef, useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { toPartyTurn } from '../../game/cwn/combat/ai.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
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
import { won } from '../../game/cwn/crawl/ladder.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { NewGame } from './NewWastesGame.tsx';
import { CrewScreen } from './CrewScreen.tsx';
import { TownScreen } from './TownScreen.tsx';
import { WastesHud, type WastesScreen } from './WastesHud.tsx';
import { WastesMapScreen } from './WastesMapScreen.tsx';
import { wastesCtx } from './data.ts';
import { loadWastesWorld, saveWastesWorld } from './storage-world.ts';

const ctx = wastesCtx;

/** `#/chrome/wastes`: the Chrome Wastes game: the map, the rig, and what waits on the road. */
export function WastesApp(props: { operators: readonly Operator[]; seed: string | null }) {
  const [world, setWorld] = useState<WastesWorld | null>(loadWastesWorld);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [screen, setScreen] = useState<WastesScreen>('map');
  const fightRng = useRef<Rng | null>(null);
  const [, redraw] = useState(0);
  const [cyber, setCyber] = useState(false);

  /** Runs a world action with the world's own dice, then saves. */
  const play = (fn: (w: WastesWorld, rng: Rng) => string | null) => {
    if (!world) return;
    const rng = rngFromState(world.rng);
    const why = fn(world, rng);
    world.rng = rng.state() as WastesWorld['rng'];
    setMessage(typeof why === 'string' ? why : null);
    saveWastesWorld(world);
    redraw((n) => n + 1);
  };

  if (!world) {
    return (
      <NewGame
        ctx={ctx}
        operators={props.operators}
        seed={props.seed}
        onStart={(w) => {
          saveWastesWorld(w);
          setWorld(w);
        }}
      />
    );
  }

  const startFight = (begin: (w: WastesWorld, rng: Rng) => Battle) => {
    const rng = rngFromState(world.rng);
    const b = begin(world, rng);
    toPartyTurn(b, rng);
    fightRng.current = rng;
    setBattle(b);
  };

  if (battle && fightRng.current) {
    return (
      <BattleView title="Fight" battle={battle} rng={fightRng.current}>
        <button
          type="button"
          class="create"
          onClick={() => {
            play((w) => {
              if (w.crawl) endCrawlFight(ctx, w, battle, fightRng.current as Rng);
              else endFight(ctx, w, battle, fightRng.current as Rng);
              w.rng = (fightRng.current as Rng).state() as WastesWorld['rng'];
              return null;
            });
            setBattle(null);
          }}
        >
          {world.crawl ? 'Back to the crawl' : 'Back to the road'}
        </button>
      </BattleView>
    );
  }

  if (won(ctx, world) && !world.ladder.ended && !world.over) {
    return <EndingScreen ctx={ctx} play={play} />;
  }

  if (world.crawl && world.net && cyber) {
    return (
      <NetScreen
        ctx={ctx}
        world={world}
        play={play}
        message={message}
        onCrew={() => setCyber(false)}
      />
    );
  }

  if (world.crawl) {
    return (
      <CrawlScreen
        onCyber={() => setCyber(true)}
        ctx={ctx}
        world={world}
        play={play}
        message={message}
        onFight={() => startFight((w, rng) => beginCrawlFight(ctx, w, rng))}
      />
    );
  }

  const here = siteHere(ctx, world);
  const town = here && here.kind !== 'crawl' && !world.encounter && !world.over ? here.name : null;
  const shown = town ? screen : screen === 'town' ? 'map' : screen;
  return (
    <div class="wastes-screen">
      <WastesHud
        ctx={ctx}
        world={world}
        screen={shown}
        town={town}
        onScreen={(s) => {
          setMessage(null);
          setScreen(s);
        }}
      />
      {shown === 'map' && (
        <WastesMapScreen
          ctx={ctx}
          world={world}
          play={play}
          message={message}
          onFight={() => startFight((w, rng) => beginFight(ctx, w, rng))}
          onTown={town ? () => setScreen('town') : null}
          onRestart={() => {
            saveWastesWorld(null);
            setWorld(null);
          }}
        />
      )}
      {shown === 'town' && <TownScreen ctx={ctx} world={world} play={play} message={message} />}
      {shown === 'crew' && <CrewScreen ctx={ctx} world={world} play={play} message={message} />}
    </div>
  );
}
