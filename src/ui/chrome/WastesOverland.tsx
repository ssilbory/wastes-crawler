import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { readHandover, readRigNews } from '../../game/cwn/wastes/rig-news.ts';
import { busy } from '../../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { handoverView, rigNews } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { PHONE, useMedia } from '../media.ts';
import type { OpenSheet } from './CharacterDialog.tsx';
import { CrewScreen } from './CrewScreen.tsx';
import { HandoverPopup } from './HandoverPopup.tsx';
import { LeavePopup } from './LeavePopup.tsx';
import { RigChip, RigPopup } from './RigPopup.tsx';
import { TownScreen } from './TownScreen.tsx';
import type { useCourse } from './use-course.ts';
import { WastesHud } from './WastesHud.tsx';
import { WastesMapScreen } from './WastesMapScreen.tsx';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';

/**
 * The campaign out of a fight or a site: the map, the town here, or the crew and rig, and over them
 * leaving the rig and what became of it.
 */
export function WastesOverland(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  message: string | null;
  operators: readonly Operator[];
  screen: WastesScreen;
  town: string | null;
  course: ReturnType<typeof useCourse>;
  onScreen: (s: WastesScreen) => void;
  onCharacter: OpenSheet;
  onCreate: (() => void) | null;
  onFight: (fromRig: boolean) => void;
  /** Picks this operator on the crew page. */
  leveling: { key: string } | null;
}): JSX.Element {
  const { ctx, world, screen, town, course, onScreen, onCreate } = props;
  const [open, setOpen] = useState<'leave' | 'rig' | null>(null);
  const phone = useMedia(PHONE);
  const news = rigNews(ctx, world);
  const handover = world.over ? null : handoverView(ctx, world);
  const stopped = busy(world) !== null;
  const parked = world.away && (
    <RigChip
      news={news !== null && !news.read}
      onOpen={() => {
        setOpen('rig');
        if (news && !news.read) props.play(readRigNews);
      }}
    />
  );
  const popups = (
    <>
      {open === 'leave' && !stopped && (
        <LeavePopup ctx={ctx} world={world} play={props.play} onClose={() => setOpen(null)} />
      )}
      {open === 'rig' && world.away && (
        <RigPopup
          ctx={ctx}
          world={world}
          play={props.play}
          onClose={() => setOpen(null)}
          onCourse={stopped ? null : course.follow}
        />
      )}
      {handover && <HandoverPopup view={handover} onRead={() => props.play(readHandover)} />}
    </>
  );
  const parts = {
    ctx,
    world,
    play: props.play,
    message: props.message,
    onCharacter: props.onCharacter,
  };
  const onLeave = () => setOpen('leave');
  if (screen === 'map')
    return (
      <>
        <WastesMapScreen
          key={world.map}
          {...parts}
          tabs={
            <WastesTabs
              crew={world.crew}
              screen={screen}
              town={town}
              onCreateOperator={onCreate}
              onScreen={onScreen}
              compact={phone}
            />
          }
          dest={course.dest}
          onPick={course.pick}
          onFight={props.onFight}
          onTown={town ? () => onScreen('town') : null}
          parked={parked}
          onLeave={onLeave}
        />
        {popups}
      </>
    );
  return (
    <>
      <WastesHud
        ctx={ctx}
        world={world}
        screen={screen}
        town={town}
        parked={parked}
        onScreen={onScreen}
      />
      {screen === 'town' ? (
        <TownScreen {...parts} operators={props.operators} onCreate={onCreate} onLeave={onLeave} />
      ) : (
        <CrewScreen {...parts} show={props.leveling} />
      )}
      {popups}
    </>
  );
}
