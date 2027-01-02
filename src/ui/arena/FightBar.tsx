import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Popup } from '../Popup.tsx';

/**
 * A fight's round and its buttons. `more` stands on the bar in a wide window; on a phone it is
 * behind a More button, as `log` is behind a Log button. `more` takes what closes its window.
 */
export function FightBar(props: {
  round: number;
  phone: boolean;
  /** Always on the bar. */
  children?: ComponentChildren;
  more?: ((close: () => void) => ComponentChildren) | null;
  /** The log's window; null where the log is on the screen. */
  log: ComponentChildren | null;
}) {
  const [open, setOpen] = useState<'more' | 'log' | null>(null);
  const close = () => setOpen(null);
  const { phone, more, log } = props;
  return (
    <div class="fight-bar">
      <span class="round">Round {Math.min(props.round, 100)}</span>
      {props.children}
      {more && !phone && more(() => {})}
      {log && (
        <button type="button" class="secondary" onClick={() => setOpen('log')}>
          Log
        </button>
      )}
      {more && phone && (
        <button type="button" class="secondary" onClick={() => setOpen('more')}>
          More
        </button>
      )}
      {open === 'more' && more && phone && (
        <Popup size="screen" label="More" title="More" onClose={close}>
          <div class="fight-more">{more(close)}</div>
        </Popup>
      )}
      {open === 'log' && log && (
        <Popup size="screen" class="fight-log-sheet" label="Log" title="Log" onClose={close}>
          {log}
        </Popup>
      )}
    </div>
  );
}
