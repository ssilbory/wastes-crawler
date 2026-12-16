import { PHONE, useMedia } from '../media.ts';
import { useSettings } from '../settings-store.ts';

/**
 * How a Chrome fight fills its window (battle.css). `stacked`: the field, the orders under it, and
 * the log under them. `split`, in a short window: the field and log beside the orders. `tall` and
 * `side`, on a phone held upright or sideways: the field over or beside the orders, with the orders
 * in more tabs and the log behind a button.
 */
export type FightLayout = 'stacked' | 'split' | 'tall' | 'side';

export function useFightLayout(): FightLayout {
  const large = useSettings().textSize === 'large';
  const sideways = useMedia('(orientation: landscape) and (max-height: 500px)');
  const phone = useMedia(PHONE);
  const short = useMedia(`(max-height: ${large ? 880 : 690}px)`);
  if (sideways) return 'side';
  if (phone) return 'tall';
  return short ? 'split' : 'stacked';
}

export const onPhone = (l: FightLayout) => l === 'tall' || l === 'side';
