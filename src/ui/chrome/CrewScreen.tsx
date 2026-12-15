import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { FrailtyPanel } from './FrailtyPanel.tsx';
import { DroneMods } from './DroneMods.tsx';
import { GaragePanel } from './GaragePanel.tsx';
import { RigSheet } from './RigSheet.tsx';
import { HackingPanel } from './HackingPanel.tsx';
import { LevelUpPanel } from './LadderPanels.tsx';
import { PassengersPanel } from './PassengersPanel.tsx';
import { MagicPanel } from './MagicPanel.tsx';
import { TreasurePanel } from './TreasurePanel.tsx';
import { RoadLog } from './RoadLog.tsx';
import { UpkeepPanel } from './UpkeepPanel.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** The crew and the rig between fights (Sam's call, phase 9b): levels, magic, hacking, and mods. */
export function CrewScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  onCharacter: (id: string) => void;
}) {
  const { ctx, world, play } = props;
  return (
    <section class="wastes-pages" aria-label="Crew and rig" tabIndex={0}>
      {props.message && (
        <p class="error" role="alert">
          {props.message}
        </p>
      )}
      <LevelUpPanel ctx={ctx} world={world} play={play} onCharacter={props.onCharacter} />
      <PassengersPanel ctx={ctx} world={world} play={play} />
      <FrailtyPanel ctx={ctx} world={world} play={play} />
      <MagicPanel ctx={ctx} world={world} play={play} />
      <TreasurePanel ctx={ctx} world={world} play={play} />
      <HackingPanel ctx={ctx} world={world} play={play} onCharacter={props.onCharacter} />
      <RigSheet ctx={ctx} world={world} />
      <GaragePanel ctx={ctx} world={world} play={play} />
      <DroneMods ctx={ctx} world={world} play={play} />
      <UpkeepPanel ctx={ctx} world={world} />
      <RoadLog world={world} lines={6} />
    </section>
  );
}
