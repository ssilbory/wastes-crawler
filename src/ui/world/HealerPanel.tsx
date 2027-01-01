import { useState } from 'preact/hooks';
import { reviveFallen } from '../../game/world/healer.ts';
import type { World } from '../../game/world/types.ts';
import { healerView, leavingWarning, reviveOffered } from '../../render/healer-view.ts';
import { data } from '../builder/data.ts';
import { PagedCard } from '../PagedCard.tsx';
import { PanelPages } from './PanelPages.tsx';

type HealerView = NonNullable<ReturnType<typeof healerView>>;

/** Who can revive whom, for the window and the popup alike. */
function Healers(props: {
  world: World;
  view: HealerView;
  onMessage: (text: string | null) => void;
  onChange: () => void;
}) {
  const { world: w, view } = props;
  return (
    <>
      <p class="hint">The slain can be revived here, before the party moves on or rests.</p>
      {view.healers.map((h) => (
        <div key={h.id} class="parley" role="group" aria-label={h.name}>
          <p>
            <strong>{h.name}</strong>: {h.effortLeft} Effort left today
          </p>
          {h.unable && <p class="hint">{h.unable}</p>}
          {view.fallen.map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={!!h.unable}
              onClick={() => {
                const r = reviveFallen(w, data, h.id, f.id);
                props.onMessage(r.ok ? null : r.reason);
                props.onChange();
              }}
            >
              Revive {f.name}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

/** Revive the Fallen for the party's Healers, in the aftermath of a fight (Phase 14d). */
export function HealerPanel(props: { world: World; onChange: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const view = healerView(props.world, data);
  if (!view || props.world.encounter) return null;
  return (
    <PanelPages label="Revive the Fallen" message={message}>
      <Healers {...props} view={view} onMessage={setMessage} />
    </PanelPages>
  );
}

/**
 * Whether to ask about reviving the fallen before the party moves on: a Healer here has Effort
 * for it, and the party hasn't said "Not now" to these fallen. While asked, the screen holds its
 * moves; once waved away, the dock's panel still offers it until the party leaves.
 */
export function useReviveAsk(w: World): { open: boolean; dismiss: () => void } {
  const [waved, setWaved] = useState<World['fallen']>(null);
  const open = !w.encounter && w.fallen !== waved && reviveOffered(healerView(w, data));
  return { open, dismiss: () => setWaved(w.fallen) };
}

/** The popup that asks, over the view, before the party moves on; it can be waved away. */
export function RevivePopOut(props: { world: World; onChange: () => void; onLeave: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const view = healerView(props.world, data);
  if (!view) return null;
  return (
    <PagedCard
      class="panel"
      label="Revive the Fallen"
      alert={message}
      follow
      foot={
        <button type="button" class="secondary" onClick={props.onLeave}>
          Not now
        </button>
      }
    >
      <p class="bump">{leavingWarning(view)}</p>
      <Healers {...props} view={view} onMessage={setMessage} />
    </PagedCard>
  );
}
