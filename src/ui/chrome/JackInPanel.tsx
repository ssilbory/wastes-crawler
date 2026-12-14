import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { deckOf, fileSlots } from '../../game/cwn/hacking.ts';
import { stickSlots } from '../../game/cwn/wastes/storage.ts';
import { networkOf } from '../../game/cwn/net/graph.ts';
import { jackIn, pickUpLink, wirelessNodes } from '../../game/cwn/net/session.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
type Crawl = NonNullable<WastesWorld['crawl']>;

/** Whether the crew stands on its dropped remote link. */
const onLink = (crawl: Crawl) =>
  crawl.link !== null &&
  crawl.link.level === crawl.level &&
  crawl.link.at.x === crawl.at.x &&
  crawl.link.at.y === crawl.at.y;

/** Whether the network panel has anything here: the site has a network, or the link lies here. */
export const networkHere = (ctx: WastesContext, world: WastesWorld): boolean =>
  networkOf(ctx, (world.crawl as Crawl).site) !== null || onLink(world.crawl as Crawl);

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
  const crawl = world.crawl as Crawl;
  const hackers = world.crew.filter((o) => deckOf(ctx.data, o) && crawl.hacker?.id !== o.id);
  const [who, setWho] = useState(hackers[0]?.id ?? '');
  const reach = world.net ? [] : wirelessNodes(ctx, world);
  const [far, setFar] = useState(reach[0]?.key ?? '');
  const link = crawl.link;
  if (!networkHere(ctx, world)) return null;
  const left = crawl.hacker;
  const selected = hackers.find((o) => o.id === who);
  const deck = selected && deckOf(ctx.data, selected);
  return (
    <section class="sheet" aria-label="Network">
      <h2>Network</h2>
      {!world.net &&
        selected &&
        deck &&
        selected.loaded.length + fileSlots(world, selected) >= deck.memory && (
          <p class="hint">
            Deck full. Copying a file needs one free slot.{' '}
            {stickSlots(selected) > selected.onStick.length
              ? `Open ${selected.name}’s character sheet to offload a program before jacking in.`
              : 'Free up memory at the rig or bring a memory stick with space.'}
          </p>
        )}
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
          {onLink(crawl) && (
            <button type="button" onClick={() => play((w) => pickUpLink(w))}>
              Pick it up
            </button>
          )}
        </p>
      )}
    </section>
  );
}
