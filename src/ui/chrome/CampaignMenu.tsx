import { useCallback, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { useProvideScreenMenu } from '../screen-menu.ts';
import { SheetDialog } from '../world/SheetDialog.tsx';
import { wastesCtx } from './data.ts';
import { JobJournal } from './JobJournal.tsx';
import { KnownFoesPanel } from './KnownFoesPanel.tsx';
import { LeadsPanel } from './LadderPanels.tsx';
import { LevelUpPrompt } from './LevelUpDialog.tsx';
import { crewLabel } from './level-progress.ts';
import { RoadLog } from './RoadLog.tsx';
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
  const [panel, setPanel] = useState<'Contracts' | 'Leads' | 'Known foes' | 'Road log' | null>(
    null,
  );
  const close = useCallback(() => setPanel(null), []);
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
        <SheetDialog title={panel} onClose={close}>
          {panel === 'Leads' ? (
            <LeadsPanel ctx={wastesCtx} world={props.world} />
          ) : panel === 'Known foes' ? (
            <KnownFoesPanel ctx={wastesCtx} world={props.world} />
          ) : panel === 'Contracts' ? (
            <section class="sheet" aria-label="Contracts">
              <JobJournal
                ctx={wastesCtx}
                world={props.world}
                play={props.play}
                onCourse={
                  props.onCourse &&
                  ((to) => {
                    close();
                    props.onCourse?.(to);
                  })
                }
              />
            </section>
          ) : (
            <RoadLog world={props.world} lines={props.world.log.length} />
          )}
        </SheetDialog>
      )}
      {props.play && <LevelUpPrompt ctx={wastesCtx} world={props.world} play={props.play} />}
    </>
  );
}
