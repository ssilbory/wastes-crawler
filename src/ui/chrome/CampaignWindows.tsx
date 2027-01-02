import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dropJob } from '../../game/cwn/jobs/board.ts';
import { contractRows, foeRows, leadRows, type JournalRow } from '../../render/journal-rows.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { LogWindow } from '../LogWindow.tsx';
import { Popup } from '../Popup.tsx';
import { wastesCtx as ctx } from './data.ts';
import { ListDetail, lines } from '../ListDetail.tsx';

export type CampaignWindow = 'Contracts' | 'Leads' | 'Known foes' | 'Road log';

const LISTS = { Contracts: contractRows, Leads: leadRows, 'Known foes': foeRows };

/**
 * A window of the campaign's records over the screen. Without `play` and `onCourse` (in a fight or
 * a site) no job can be given up and no course set.
 */
export function CampaignWindowPopup(props: {
  window: CampaignWindow;
  world: WastesWorld;
  onClose: () => void;
  play?: ((fn: (w: WastesWorld, rng: Rng) => string | null) => void) | null;
  /** Picks a hex on the map, with the window closed. */
  onCourse?: ((to: Hex) => void) | null;
}) {
  const { window: name, world, play, onCourse, onClose } = props;
  const actions = ({ name: what, course, drops }: JournalRow) => (
    <>
      {course && onCourse && (
        <button
          type="button"
          aria-label={`Set course for ${what}`}
          onClick={() => {
            onClose();
            onCourse(course);
          }}
        >
          Set course
        </button>
      )}
      {drops && play && (
        <ConfirmButton
          key={drops.job}
          class="secondary"
          label={`Abandon ${what}`}
          confirm={drops.warning}
          onConfirm={() => play((w) => dropJob(ctx, w, drops.job))}
        >
          Abandon
        </ConfirmButton>
      )}
    </>
  );
  return (
    <Popup size="screen" class="wastes-popup" label={name} title={name} onClose={onClose}>
      {name === 'Road log' ? (
        <LogWindow
          label="Road log"
          newest="bottom"
          rows={4}
          fill
          live={false}
          lines={world.log.map((text, key) => ({ key, text }))}
        />
      ) : (
        <section class="wastes-panel wastes-window" aria-label={name}>
          <ListDetail
            label={name}
            items={LISTS[name](ctx, world)}
            text={(r) => lines(r.text)}
            actions={actions}
            empty={
              name === 'Contracts' ? 'No contracts accepted.' : 'The crew hasn’t met any foes yet.'
            }
          />
        </section>
      )}
    </Popup>
  );
}
