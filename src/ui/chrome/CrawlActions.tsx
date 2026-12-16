import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { disarmTrap, lootCache, workLock } from '../../game/cwn/crawl/act.ts';
import { leaveSite, takeStairs, turnCrew } from '../../game/cwn/crawl/walk.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';

export type CrawlPopup = 'map' | 'network' | 'log' | 'notes' | 'actions';

/**
 * What the crew can do where it stands in a site. On a phone only the likeliest show, beside a
 * button for a card with them all.
 */
export function CrawlActions(props: {
  ctx: WastesContext;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  onOpen: (p: CrawlPopup) => void;
  /** The site has a network, or a dropped link lies here. */
  network: boolean;
  /** The crew stands at the way out. */
  atExit: boolean;
  few: boolean;
}) {
  const { ctx, play, few } = props;
  const button = (
    label: string,
    fn: (w: WastesWorld, rng: Rng) => string | null,
    { lit = false, always = false } = {},
  ) =>
    (always || !few) && (
      <button type="button" class={lit ? 'create' : undefined} onClick={() => play(fn)}>
        {label}
      </button>
    );
  const open = (p: CrawlPopup, label: string) => (
    <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen(p)}>
      {label}
    </button>
  );
  return (
    <>
      {button('Turn around', (w) => turnCrew(w, 'around'))}
      {button('Stairs', (w, rng) => takeStairs(ctx, w, rng), { always: true })}
      {button('Loot', (w, rng) => lootCache(ctx, w, rng), { always: true })}
      {button('Pick the lock', (w, rng) => workLock(ctx, w, rng, 'pick'))}
      {button('Force it', (w, rng) => workLock(ctx, w, rng, 'force'))}
      {button('Disarm', (w, rng) => disarmTrap(ctx, w, rng))}
      {props.network && open('network', 'Jack in')}
      {!few && open('log', 'Road log')}
      {button('Back to the rig', (w) => leaveSite(ctx, w), {
        lit: props.atExit,
        always: props.atExit,
      })}
      {few && open('actions', 'Actions')}
    </>
  );
}
