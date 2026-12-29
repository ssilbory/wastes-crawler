import type { ComponentChildren } from 'preact';
import type { World } from '../../game/world/types.ts';
import { lineDetail } from '../../render/inventory-view.ts';
import type { AnimalView } from '../../render/mounts-view.ts';
import { ItemLine, type OpenLine } from './ItemLine.tsx';
import { LoadBar } from './LoadBar.tsx';
import { MountFigure } from './MountFigure.tsx';
import { MountRiders, RiderFace } from './MountRiders.tsx';

/** Why an action was refused, and which refusal it is: the same words again are said again. */
export interface Refusal {
  text: string;
  n: number;
}

/** One animal: its picture, hit points, load, rider and actions, with its load or riders opened. */
export function MountCard(props: {
  world: World;
  animal: AnimalView;
  /** Which of the list's buttons is open: "mount-0 load" or "mount-0 rider". */
  lines: OpenLine;
  /** Why the last action was refused, if it was this animal's. */
  problem: Refusal | null;
  onRider: (memberId: string | null) => void;
  /** Selling it or setting it loose. */
  children: ComponentChildren;
}) {
  const { world: w, animal: a, lines } = props;
  const { saddle } = a;
  const [load, rider] = [`${a.id} load`, `${a.id} rider`];
  const opens = (id: string) => ({
    type: 'button' as const,
    'data-line': id,
    'aria-expanded': lines.open === id,
    onClick: () => lines.toggle(id),
  });
  const open = lines.open === load || lines.open === rider;
  return (
    <li class={open ? 'mount-card open' : 'mount-card'}>
      <div role="group" aria-label={a.name}>
        <div class="mount-top">
          <MountFigure kind={a.figure} health={a.health} />
          <p class="mount-name">
            <strong>{a.name}</strong> <small>{a.role}</small>
          </p>
          <p class="mount-hp">
            <span>
              HP {a.hp}/{a.maxHp}
            </span>
            <span class={`hp-bar ${a.health}`} aria-hidden="true">
              <span style={{ width: `${a.hpPercent}%` }} />
            </span>
          </p>
          <button class="mount-load" {...opens(load)}>
            <span>Load </span>
            <LoadBar bar={a.bar} />
          </button>
          <div class="mount-foot">
            {saddle && (
              <button class="mount-rider" {...opens(rider)}>
                <RiderFace world={w} id={saddle.rider?.id ?? null} />
                <span>
                  <span class="sr-only">Rider: </span>
                  {saddle.rider?.name ?? 'No rider'}
                </span>
              </button>
            )}
            {props.children}
          </div>
          {props.problem && (
            <p key={props.problem.n} class="mount-problem warning" role="alert">
              {props.problem.text}
            </p>
          )}
        </div>
        {lines.open === rider && (
          <div class="item-actions">
            <MountRiders world={w} animal={a} onPick={props.onRider} />
          </div>
        )}
        {lines.open === load && (
          <div class="item-actions">
            {a.lines.length === 0 && <p>Carries nothing.</p>}
            <ul class="item-lines">
              {a.lines.map((l) => (
                <ItemLine
                  key={l.index}
                  id={String(l.index)}
                  icon={l.icon}
                  mark={l.mark}
                  name={l.name}
                  detail={lineDetail(l)}
                  count={l.quantity}
                  load={l.encumbrance}
                />
              ))}
            </ul>
            <p class="hint">Hand gear to a mount, or take it back, in the shop.</p>
          </div>
        )}
      </div>
    </li>
  );
}
