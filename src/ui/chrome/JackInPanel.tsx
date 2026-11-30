import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { deckOf } from '../../game/cwn/hacking.ts';
import { networkOf } from '../../game/cwn/net/graph.ts';
import { jackIn, pickUpLink, wirelessNodes } from '../../game/cwn/net/session.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The network from the crawl (CWN 4.1.2; Sam's calls, Networks and Remote links): jacking in by
 * cable, wirelessly, or through a remote link; going back to the hacker's view; picking up a link.
 */
export function JackInPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCyber: () => void;
}) {
  const { ctx, world, play } = props;
  const crawl = world.crawl as NonNullable<WastesWorld['crawl']>;
  const hackers = world.crew.filter((o) => deckOf(ctx.data, o) && crawl.hacker?.id !== o.id);
  const [who, setWho] = useState(hackers[0]?.id ?? '');
  const reach = world.net ? [] : wirelessNodes(ctx, world);
  const [far, setFar] = useState(reach[0]?.key ?? '');
  const link = crawl.link;
  const onLink =
    link && link.level === crawl.level && link.at.x === crawl.at.x && link.at.y === crawl.at.y;
  if (!networkOf(ctx, crawl.site) && !onLink) return null;
  const left = crawl.hacker;
  return (
    <section class="sheet" aria-label="Network">
      <h2>Network</h2>
      {world.net ? (
        <p>
          {world.crew.find((o) => o.id === world.net?.hacker)?.name} is jacked in ({world.net.via})
          {left ? `, left behind on level ${left.level + 1} at ${left.at.x},${left.at.y}` : ''}.{' '}
          <button type="button" class="create" onClick={props.onCyber}>
            To cyberspace
          </button>
        </p>
      ) : hackers.length === 0 ? (
        <p class="hint">No one here has a deck in use.</p>
      ) : (
        <div class="actions">
          <Select
            label="Hacker"
            value={who}
            options={hackers.map((o) => ({ value: o.id, label: o.name }))}
            onChange={setWho}
          />
          <button
            type="button"
            onClick={() => play((w) => jackIn(ctx, w, who, { wireless: null, remote: false }))}
          >
            Jack in here
          </button>
          {world.stash.remoteLinks > 0 && (
            <button
              type="button"
              onClick={() => play((w) => jackIn(ctx, w, who, { wireless: null, remote: true }))}
            >
              Jack in through a remote link ({world.stash.remoteLinks})
            </button>
          )}
          {reach.length > 0 && (
            <>
              <Select
                label="Wireless to"
                value={far}
                options={reach.map((n) => ({ value: n.key, label: n.name }))}
                onChange={setFar}
              />
              <button
                type="button"
                onClick={() => play((w) => jackIn(ctx, w, who, { wireless: far, remote: false }))}
              >
                Jack in wireless (-2)
              </button>
            </>
          )}
        </div>
      )}
      {link && (
        <p>
          A remote link is down on level {link.level + 1} at {link.at.x},{link.at.y}.{' '}
          {onLink && (
            <button type="button" onClick={() => play((w) => pickUpLink(w))}>
              Pick it up
            </button>
          )}
        </p>
      )}
    </section>
  );
}
