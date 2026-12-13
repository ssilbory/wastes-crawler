import type { NetEffect } from '../../render/net-fx.ts';
import './net-fx.css';

/** Only the overlay is replaced on a new hit so keyboard focus stays on the button. */
export function NetPulse({ effect }: { effect: NetEffect }) {
  return (
    <span aria-hidden="true" class={`net-pulse ${effect.kind}`}>
      {!!effect.damage && <span class="net-loss">−{effect.damage}</span>}
    </span>
  );
}
