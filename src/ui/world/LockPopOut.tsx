import { useEffect, useState } from 'preact/hooks';
import { disarmDoor, openDoor } from '../../game/dungeon/doors.ts';
import { disarmChest, openChest } from '../../game/world/chests.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import { lockView, type LockAction } from '../../render/lock-view.ts';
import { data } from '../builder/data.ts';
import { useDoubleClickGuard } from '../double-click.ts';
import { workResult } from './work-result.ts';
import { LockArt } from './LockArt.tsx';
import { PagedCard } from '../PagedCard.tsx';

/** Who tries, and what the party's gear does to it. */
const by = (a: LockAction) => [a.hand ?? 'no one', a.gear].filter(Boolean).join(', ');

/**
 * The locked chest, vault, or door before the party (docs/rules-adaptation.md, Locks and chests),
 * popping out on reaching it: disarm its spotted trap, pick the lock, force it, or leave it until
 * the party comes back. Each try takes a turn below ground.
 */
export function LockPopOut(props: {
  world: World;
  hidden: boolean;
  onChange: () => void;
  onReport?: ((text: string) => void) | undefined;
}) {
  const w = props.world;
  const [left, setLeft] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const tell = (refused: string | null, came: string | null = null) => {
    setRefusal(refused);
    setResult(came);
  };
  const guard = useDoubleClickGuard();
  const view = lockView(w, data);
  // Walking off it lets it pop out again on coming back.
  useEffect(() => {
    if (view?.at !== left) setLeft(null);
    tell(null);
  }, [view?.at]);
  if (!view || props.hidden || w.encounter || left === view.at) return null;
  const door = view.kind === 'door';
  const turn = w.dungeon ? ', 1 turn' : '';
  const run = (action: () => TownResult) => {
    const start = w.log.length;
    const r = action();
    if (!r.ok) tell(r.reason);
    else {
      const came = props.onReport && workResult(w.log, start, 'check');
      tell(null, came || null);
      if (came) props.onReport?.(came);
    }
    props.onChange();
  };
  const leave = () => {
    setLeft(view.at);
    tell(null);
  };
  return (
    <PagedCard
      class="panel lock-pop"
      label={`A locked ${view.kind}`}
      modal={false}
      onEscape={leave}
      alert={refusal}
      note={result}
      follow
      foot={
        <button type="button" onClick={leave}>
          Leave it
        </button>
      }
    >
      <LockArt kind={view.kind} />
      <p>{view.trap}</p>
      <div class="button-lines" onClickCapture={guard}>
        {view.disarm && (
          <button
            type="button"
            onClick={() => run(() => (door ? disarmDoor(w, data) : disarmChest(w, data)))}
          >
            Disarm the trap ({by(view.disarm)}
            {turn})
          </button>
        )}
        <button
          type="button"
          onClick={() => run(() => (door ? openDoor(w, data, 'pick') : openChest(w, data, 'pick')))}
        >
          Pick the lock ({by(view.pick)}
          {turn})
        </button>
        <button
          type="button"
          onClick={() =>
            run(() => (door ? openDoor(w, data, 'force') : openChest(w, data, 'force')))
          }
        >
          {view.forceLabel} ({by(view.force)}
          {turn})
        </button>
      </div>
      {view.noise && <p class="hint">{view.noise}</p>}
    </PagedCard>
  );
}
