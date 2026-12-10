// The dungeon screen's keys: what each remappable move does, and the keys bound to an action.
import type { KeyAction } from '../../data/schemas/index.ts';
import type { PartyMove as Move } from '../../render/dungeon-motion.ts';
import { keyLabel } from '../../render/settings-view.ts';
import { getSettings } from '../settings-store.ts';

/** What each remappable move does here; Search and the stairs are handled on their own. */
export const MOVES: Record<Exclude<KeyAction, 'search' | 'stairs'>, Move> = {
  forward: { step: 'forward' },
  back: { step: 'back' },
  'turn-left': { turn: 'left' },
  'turn-right': { turn: 'right' },
  'step-left': { step: 'left' },
  'step-right': { step: 'right' },
};

/** The keys bound to an action, for screen readers, as aria-keyshortcuts names them. */
export const keysFor = (action: KeyAction) =>
  getSettings()
    .keys[action].map((k) => (k === ' ' ? 'Space' : keyLabel(k)))
    .join(' ') || undefined;
