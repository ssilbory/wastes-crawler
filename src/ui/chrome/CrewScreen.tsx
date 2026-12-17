import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { crewTabs, type CrewTab } from '../../render/campaign-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { CrewList } from './CrewList.tsx';
import { DroneMods } from './DroneMods.tsx';
import { GaragePanel } from './GaragePanel.tsx';
import { HackingPanel } from './HackingPanel.tsx';
import { MagicPanel } from './MagicPanel.tsx';
import { RigSheet } from './RigSheet.tsx';
import { UpkeepPanel } from './UpkeepPanel.tsx';
import { WastesPage } from './WastesPage.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** The crew and the rig between fights (Sam's call, phase 9b): levels, magic, hacking, and mods. */
export function CrewScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  onCharacter: OpenSheet;
  /** An operator whose level ups to open on. */
  show: { key: string } | null;
}) {
  const { ctx, world, play, onCharacter, show } = props;
  const [tab, setTab] = useState<CrewTab>('crew');
  useEffect(() => {
    if (show) setTab('crew');
  }, [show]);
  const parts = { ctx, world, play };
  const panels: Record<CrewTab, () => JSX.Element> = {
    crew: () => <CrewList {...parts} onCharacter={onCharacter} show={show} />,
    magic: () => <MagicPanel {...parts} />,
    hacking: () => <HackingPanel {...parts} onCharacter={onCharacter} />,
    rig: () => <RigSheet ctx={ctx} world={world} />,
    garage: () => <GaragePanel {...parts} />,
    drones: () => <DroneMods {...parts} />,
    upkeep: () => <UpkeepPanel ctx={ctx} world={world} />,
  };
  return (
    <WastesPage
      label="Crew and rig"
      tabs={crewTabs(ctx, world)}
      tab={tab}
      onTab={setTab}
      panel={(key) => panels[key]()}
      world={world}
      message={props.message}
    />
  );
}
