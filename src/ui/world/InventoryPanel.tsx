import { useState } from 'preact/hooks';
import type { ItemLocation } from '../../data/schemas/index.ts';
import { lineAfter } from '../../game/character/stacks.ts';
import { dropGear, giveGear, moveGear } from '../../game/world/inventory.ts';
import { salvageGear } from '../../game/world/salvage.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import { inventoryView, type GearLine, type GearPlace } from '../../render/inventory-view.ts';
import type { LoadBar } from '../../render/load-view.ts';
import { data } from '../builder/data.ts';
import { Pages } from '../Pages.tsx';
import { GearActions } from './GearActions.tsx';
import { PlaceMark } from './ItemIcon.tsx';
import { ItemLine, useOpenLine } from './ItemLine.tsx';
import { StashLines } from './StashPanel.tsx';

const EMPTY: Record<ItemLocation, string> = {
  worn: 'Nothing worn.',
  readied: 'Nothing readied.',
  stowed: 'Nothing stowed.',
};

/** A member's gear by where it is carried, and under it the party stash, a line open at a time. */
export function InventoryPanel(props: { world: World; memberId: string; onChange: () => void }) {
  const { world: w, memberId: who } = props;
  const [message, setMessage] = useState<string | null>(null);
  const lines = useOpenLine();
  const view = inventoryView(w, data, who);
  if (!view) return null;
  const pack = () => w.members.find((m) => m.id === who)?.character.inventory ?? [];
  /** Does it, then goes to `moved` or the line's own remainder, or else to the next line. */
  const run = (line: GearLine, all: boolean, act: () => TownResult, moved?: ItemLocation) => {
    const before = pack();
    const r = act();
    setMessage(r.ok ? null : r.reason);
    if (r.ok) {
      const order = view.places.flatMap((p) => p.lines.map((l) => l.index));
      const next = lineAfter(before, pack(), order, line.index, { all, moved });
      lines.settle(String(next?.index ?? 'none'), !all && next?.same === true);
    }
    props.onChange();
  };
  return (
    <section class="panel gear-panel" aria-label="Inventory" tabIndex={-1} ref={lines.box}>
      {view.blocked && <p class="hint">{view.blocked}</p>}
      {view.costsTurn && !view.blocked && (
        <p class="hint">Underground, each change takes a turn.</p>
      )}
      <p class="bump" role="alert">
        {message}
      </p>
      <Pages label={`${view.name}'s gear`} follow>
        {view.over && <p class="warning">{view.over}</p>}
        {view.places.map((place) => (
          <section key={place.location}>
            <PlaceHead place={place} />
            {place.lines.length === 0 && <p class="hint">{EMPTY[place.location]}</p>}
            <ul class="item-lines">
              {place.lines.map((line) => (
                <ItemLine
                  // Any change to the line starts it afresh, so an armed Drop never lands on another.
                  key={`${line.index}-${line.name}-${line.quantity}`}
                  id={String(line.index)}
                  icon={line.icon}
                  mark={line.mark}
                  name={line.name}
                  detail={[line.mark.magic && 'Magic', line.stats].filter(Boolean).join(' · ')}
                  count={line.quantity}
                  load={line.encumbrance}
                  place={line.location}
                  lines={lines}
                >
                  <GearActions
                    world={w}
                    memberId={who}
                    line={line}
                    salvager={view.salvager}
                    disabled={view.blocked !== null}
                    onMove={(to, n) =>
                      run(
                        line,
                        n === line.quantity,
                        () => moveGear(w, data, who, line.index, to, n),
                        to,
                      )
                    }
                    onGive={(to, n) =>
                      run(line, n === line.quantity, () =>
                        giveGear(w, data, who, line.index, to, n),
                      )
                    }
                    onDrop={(n) =>
                      run(line, n === line.quantity, () => dropGear(w, data, who, line.index, n))
                    }
                    onSalvage={(n) =>
                      run(line, n === line.quantity, () => salvageGear(w, data, who, line.index, n))
                    }
                  />
                </ItemLine>
              ))}
            </ul>
          </section>
        ))}
        <section aria-label="Stash">
          <StashLines world={w} lines={lines} onChange={props.onChange} />
        </section>
      </Pages>
    </section>
  );
}

function PlaceHead({ place }: { place: GearPlace }) {
  return (
    <div class="place-group">
      <h3 class="place-head">
        <PlaceMark place={place.location} /> {place.location}
      </h3>
      {place.bar ? <Bar bar={place.bar} /> : <span class="hint">Counts as readied</span>}
    </div>
  );
}

/** The load in words, and as a bar whose hatched part is what the note tells of. */
function Bar({ bar }: { bar: LoadBar }) {
  return (
    <>
      <span class="place-load">
        {bar.text}
        {bar.over && <strong class="warning"> {bar.over}</strong>}
      </span>
      <span class={bar.over ? 'load-bar over' : 'load-bar'} aria-hidden="true">
        <span class="own" style={{ width: `${bar.own}%` }} />
        <span class="other" style={{ width: `${bar.other}%` }} />
        {bar.limit !== null && <span class="limit" style={{ left: `${bar.limit}%` }} />}
      </span>
      {bar.note && (
        <span class="hint">
          <span class="load-key" aria-hidden="true" /> {bar.note}
        </span>
      )}
    </>
  );
}
