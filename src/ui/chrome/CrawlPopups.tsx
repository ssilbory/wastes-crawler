import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Here } from '../../game/cwn/crawl/levels.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Cell } from '../../rules/grid.ts';
import type { Rng } from '../../rules/rng.ts';
import { PHONE, useMedia } from '../media.ts';
import { PopOut } from '../world/PopOut.tsx';
import { CrawlActions, type CrawlPopup } from './CrawlActions.tsx';
import { CrawlMap, crawlWindow, MapKey } from './CrawlMap.tsx';
import { JackInPanel } from './JackInPanel.tsx';
import { lines } from '../ListDetail.tsx';
import { PagedCard } from '../PagedCard.tsx';

/** The cards over the crawl, one at a time: its map, the network, the notes, and the actions. */
export function CrawlPopups(props: {
  open: CrawlPopup | null;
  onOpen: (p: CrawlPopup) => void;
  onClose: () => void;
  ctx: WastesContext;
  world: WastesWorld;
  h: Here;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  notes: readonly string[];
  network: boolean;
  atExit: boolean;
  message: string | null;
  /** Walks to a square picked on the map; null in a fight. */
  onWalk: ((to: Cell) => void) | null;
  onCyber: () => void;
}) {
  const { open, onClose, ctx, world, h, notes, onWalk } = props;
  const phone = useMedia(PHONE);
  if (open === 'map')
    return (
      <PopOut label="Crawl map" modal onEscape={onClose}>
        <section class="panel dungeon-map" aria-label="Crawl map panel">
          <button type="button" onClick={onClose}>
            Close map
          </button>
          <CrawlMap
            h={h}
            label="Crawl map"
            onPick={
              onWalk
                ? (cell) => {
                    onClose();
                    onWalk(cell);
                  }
                : undefined
            }
            window={phone ? crawlWindow(h) : undefined}
          />
          <MapKey h={h} />
        </section>
      </PopOut>
    );
  if (open === 'network')
    return (
      <PagedCard label="Network" onClose={onClose} alert={props.message}>
        <JackInPanel ctx={ctx} world={world} play={props.play} onCyber={props.onCyber} />
      </PagedCard>
    );
  if (open === 'notes')
    return (
      <PagedCard label="What’s here" onClose={onClose}>
        {lines(notes)}
      </PagedCard>
    );
  if (open === 'actions')
    return (
      <PagedCard label="Actions" onClose={onClose}>
        <div class="card-buttons">
          <CrawlActions
            ctx={ctx}
            world={props.world}
            play={(fn) => {
              onClose();
              props.play(fn);
            }}
            onOpen={props.onOpen}
            network={props.network}
            atExit={props.atExit}
            few={false}
          />
        </div>
      </PagedCard>
    );
  return null;
}
