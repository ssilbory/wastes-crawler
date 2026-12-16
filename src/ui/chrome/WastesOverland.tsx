import type { JSX } from 'preact';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { PHONE, useMedia } from '../media.ts';
import type { OpenSheet } from './CharacterDialog.tsx';
import { CrewScreen } from './CrewScreen.tsx';
import { TownScreen } from './TownScreen.tsx';
import type { useCourse } from './use-course.ts';
import { WastesHud } from './WastesHud.tsx';
import { WastesMapScreen } from './WastesMapScreen.tsx';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';

/** The campaign out of a fight or a site: the map, the town here, or the crew and rig. */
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
  const phone = useMedia(PHONE);
  const parts = {
    ctx,
    world,
    play: props.play,
    message: props.message,
    onCharacter: props.onCharacter,
  };
  if (screen === 'map')
    return (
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
      />
    );
  return (
    <>
      <WastesHud ctx={ctx} world={world} screen={screen} town={town} onScreen={onScreen} />
      {screen === 'town' ? (
        <TownScreen {...parts} operators={props.operators} onCreate={onCreate} />
      ) : (
        <CrewScreen {...parts} show={props.leveling} />
      )}
    </>
  );
}
