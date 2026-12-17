import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { useProvideScreenMenu } from '../screen-menu.ts';
import { wastesCtx } from './data.ts';
import { CampaignWindowPopup, type CampaignWindow } from './CampaignWindows.tsx';
import { LevelUpPrompt } from './LevelUpDialog.tsx';
import { crewLabel } from '../../render/level-progress.ts';
import type { WastesScreen } from './WastesReadouts.tsx';

export function CampaignMenu(props: {
  world: WastesWorld;
  town: string | null;
  /** Null while a fight, crawl, or the ending holds the screen: the level-up prompt waits. */
  play: ((fn: (w: WastesWorld, rng: Rng) => string | null) => void) | null;
  onScreen: ((screen: WastesScreen) => void) | null;
  /** Opens the map with a hex picked. */
  onCourse: ((to: Hex) => void) | null;
  onCreate: (() => void) | null;
}) {
  const [panel, setPanel] = useState<CampaignWindow | null>(null);
  useProvideScreenMenu(
    [
      ...(props.onScreen
        ? [
            { id: 'map', label: 'Map' },
            { id: 'crew', label: crewLabel(props.world.crew) },
            ...(props.town ? [{ id: 'town', label: props.town }] : []),
          ]
        : []),
      ...(!props.world.over ? [{ id: 'leads', label: 'Leads' }] : []),
      { id: 'contracts', label: 'Contracts' },
      { id: 'foes', label: 'Known foes' },
      { id: 'log', label: 'Road log' },
      ...(props.onCreate ? [{ id: 'create', label: 'Character creation' }] : []),
      { id: 'slots', label: 'Return to campaign slots', rule: true },
    ],
    (id) => {
      if (id === 'map' || id === 'crew' || id === 'town') props.onScreen?.(id);
      if (id === 'leads') setPanel('Leads');
      if (id === 'contracts') setPanel('Contracts');
      if (id === 'foes') setPanel('Known foes');
      if (id === 'log') setPanel('Road log');
      if (id === 'create') props.onCreate?.();
      if (id === 'slots') location.hash = '#/chrome/wastes';
    },
  );
  return (
    <>
      {panel && (
        <CampaignWindowPopup
          key={panel}
          window={panel}
          world={props.world}
          play={props.play}
          onCourse={props.onCourse}
          onClose={() => setPanel(null)}
        />
      )}
      {props.play && <LevelUpPrompt ctx={wastesCtx} world={props.world} play={props.play} />}
    </>
  );
}
