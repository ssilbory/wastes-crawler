import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { wayTo } from '../../game/world/skull-locate.ts';
import { mapPlaces, type MapPlace } from '../../render/automap-places.ts';
import type { Automap as AutomapData } from '../../render/automap-view.ts';
import { automapWindow } from '../../render/automap-window.ts';
import { cellKey, type Cell } from '../../rules/grid.ts';
import { turnTo } from '../dialog.ts';
import { PHONE, useMedia } from '../media.ts';
import { Pages } from '../Pages.tsx';
import { Automap } from './Automap.tsx';
import { MapSymbol } from './MapSymbol.tsx';
import { PopOut } from './PopOut.tsx';
import './dungeon-map.css';

/** The minimap beside the view, a button that expands it. */
export function DungeonMinimap(props: {
  map: AutomapData;
  at: Cell;
  dark: boolean;
  open: boolean;
  onOpen: () => void;
}) {
  const { map, at } = props;
  return (
    <button
      type="button"
      class="map-preview"
      aria-label="Expand dungeon map"
      aria-expanded={props.open}
      onClick={props.onOpen}
    >
      {props.dark ? (
        'Map dark'
      ) : (
        <Automap map={map} at={at} label="Minimap" window={automapWindow(map, at)} variant="mini" />
      )}
    </button>
  );
}

function PlaceName({ place }: { place: MapPlace }) {
  return (
    <span class="place-name">
      {place.entries.map((entry) => (
        <span key={entry.kind}>
          <MapSymbol entry={entry} />
          {entry.title}
        </span>
      ))}
    </span>
  );
}

export function DungeonMapPopOut(props: {
  map: AutomapData;
  levelName: string;
  at: Cell;
  dark: boolean;
  onClose: () => void;
  distance: (cell: Cell) => number;
  onPick: (cell: Cell) => void;
}) {
  const { map, at } = props;
  const phone = useMedia(PHONE);
  const [keyOpen, setKeyOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const toggle = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const places = props.dark ? [] : mapPlaces(map, props.distance);
  const active = places.find((p) => p.key === selected);
  const browsing = phone && keyOpen;
  const here = active && cellKey(active) === cellKey(at);
  const known = active && map.cells.some((c) => c.key === cellKey(active));
  const walkable = known && !here && Number.isFinite(props.distance(active));
  const label = 'Map of ' + props.levelName;

  useLayoutEffect(() => {
    const current = list.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (browsing) current?.focus({ preventScroll: true });
    if (current) turnTo(current);
  }, [selected, phone, keyOpen]);

  function select(key: string) {
    setSelected(key);
    if (browsing) toggle.current?.focus();
    setKeyOpen(false);
  }
  function walk(cell: Cell) {
    props.onClose();
    props.onPick({ x: cell.x, y: cell.y });
  }
  return (
    <PopOut label="Dungeon map" modal onEscape={props.onClose}>
      <section class="panel dungeon-map fantasy-map" aria-label="Automap">
        <header>
          <strong>{props.levelName}</strong>
          <button type="button" onClick={props.onClose}>
            Close map
          </button>
        </header>
        {props.dark ? (
          <p class="automap-dark" role="img" aria-label={label}>
            Too dark to read the map
          </p>
        ) : (
          <>
            {!browsing && (
              <Automap
                map={map}
                at={at}
                label={label}
                places={places}
                selected={selected}
                onPick={walk}
                onSelect={(place) => select(place.key)}
                window={phone ? automapWindow(map, active ?? at) : undefined}
              />
            )}
            {(!phone || browsing) && (
              <div class="map-key" ref={list} role="group" aria-label="Map key">
                <h3>Map key</h3>
                <Pages label="Places" follow>
                  <button type="button" aria-pressed={!active} onClick={() => select('')}>
                    <span class="party-key">▲</span> Party
                  </button>
                  {places.map((p) => (
                    <button
                      type="button"
                      key={p.key}
                      aria-pressed={selected === p.key}
                      onClick={() => select(p.key)}
                    >
                      <PlaceName place={p} />
                      <small>{wayTo(at, p)}</small>
                    </button>
                  ))}
                </Pages>
              </div>
            )}
            <div class="map-info">
              {phone && (
                <button
                  ref={toggle}
                  type="button"
                  aria-expanded={browsing}
                  onClick={() => setKeyOpen(!keyOpen)}
                >
                  {browsing ? 'Map' : 'Key'}
                </button>
              )}
              <div class="map-place">
                <Pages label="The place picked" of={selected}>
                  <div aria-live="polite">
                    {active ? (
                      <>
                        <PlaceName place={active} />
                        <small>
                          {here ? 'You are here' : wayTo(at, active)}
                          {!known ? ' · Unexplored' : !here && !walkable ? ' · No known way' : ''}
                        </small>
                      </>
                    ) : (
                      <span>
                        {browsing
                          ? 'Choose a place to inspect.'
                          : 'Inspect a mark or tap explored floor to walk.'}
                      </span>
                    )}
                  </div>
                </Pages>
              </div>
              {!browsing && walkable && (
                <button type="button" class="create" onClick={() => walk(active)}>
                  Walk here
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </PopOut>
  );
}
