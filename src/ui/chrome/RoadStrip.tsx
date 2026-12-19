import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FieldChip, FieldSide } from '../../render/cwn-field.ts';
import { flashDelay, type BattleEffects } from '../../render/fight-cues.ts';
import { fitStrip, placeAt, xOf, type Place } from '../../render/road-fit.ts';
import { unitFx, type Strip } from '../../render/road-strip.ts';
import { usePan } from '../use-pan.ts';
import { RoadFx, RoadUnit } from './RoadUnit.tsx';

/** Pixels from the edge of the box within which a unit counts as out of view. */
const EDGE = 52;

/**
 * A road fight drawn as the chase strip (Sam's ask, 2026-11-29): the vehicles by range band on
 * the road, the crew in front, riders listed under their vehicle. Click a vehicle or someone on
 * foot to aim at it, or one of the crew to give them orders. Where the road can't be drawn whole
 * at a readable size it drags sideways like the zoomed map, starting at the rig.
 */
export function RoadStrip(props: {
  party: FieldSide;
  enemy: FieldSide;
  actor: string | null;
  target: string | null;
  fx: BattleEffects;
  stamp: number;
  canPick: (c: FieldChip) => boolean;
  onPick: (c: FieldChip) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const { strip, scale } = fitStrip(props.party, props.enemy, room);
  const { height } = strip;
  // A strip drawn narrower than its box gets more road at both ends.
  const width = Math.max(strip.width, room ? room.width / scale : 0);
  const left = (strip.width - width) / 2;
  const pans = room !== null && width * scale > room.width + 1;
  const { panning, handlers } = usePan(box, pans);

  const measure = () => {
    const el = box.current;
    const road = svg.current;
    if (!el || !road || el.clientWidth === 0) return;
    // The box grows with the road up to what the screen can spare: a road too tall finds out.
    const drawn = road.style.height;
    road.style.height = '200vh';
    const next = { width: el.clientWidth, height: el.clientHeight };
    road.style.height = drawn;
    setRoom((old) => (old?.width === next.width && old.height === next.height ? old : next));
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const previousX = useRef(new Map<string, number>());
  const [braking, setBraking] = useState<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    const movement = new Set<string>();
    for (const { chip, x } of strip.units) {
      const before = previousX.current.get(chip.id);
      if (chip.vehicle && !chip.out && before !== undefined && x < before) movement.add(chip.id);
    }
    previousX.current = new Map(strip.units.map(({ chip, x }) => [chip.id, x]));
    setBraking(movement);
  }, [props.stamp]);

  /** Where a combatant, or the vehicle they ride in, is drawn across the strip. */
  const placeOf = (id: string | null) => {
    const unit = strip.units.find((u) => u.chip.id === id || u.riders.some((r) => r.id === id));
    return unit ? (unit.x - left) * scale : null;
  };
  const rig = strip.units.find(({ chip }) => chip.side === 'party' && chip.vehicle && !chip.out);
  // Read while the road is still as it was last drawn.
  const scrolled = box.current?.scrollLeft ?? 0;
  const drawn = useRef<{ strip: Strip; scale: number; width: number }>(null);
  const place = useRef<Place>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const was = drawn.current;
    const now = pans ? { strip, scale, width: room.width } : null;
    drawn.current = now;
    if (was?.strip.width === now?.strip.width && was?.scale === scale && was.width === now?.width)
      return;
    if (was) place.current = placeAt(was.strip, (scrolled + was.width / 2) / was.scale);
    if (!el || !now) return;
    const kept = place.current && xOf(strip, place.current);
    const x = kept === null ? placeOf(rig?.chip.id ?? props.actor) : kept * scale;
    if (x !== null) el.scrollLeft = x - now.width / 2;
  });
  const aimed = useRef(props.target);
  useLayoutEffect(() => {
    const el = box.current;
    const x = placeOf(props.target);
    const picked = aimed.current !== props.target;
    aimed.current = props.target;
    if (!el || x === null || !picked) return;
    if (x < el.scrollLeft + EDGE || x > el.scrollLeft + el.clientWidth - EDGE)
      el.scrollLeft = x - el.clientWidth / 2;
  }, [props.target]);

  const state = (id: string) =>
    id === props.actor ? ' rs-acting' : id === props.target ? ' rs-target' : '';
  return (
    <div
      ref={box}
      class={`battle-field road${pans ? ' pans' : ''}${panning ? ' panning' : ''}`}
      data-scrolls="map"
      {...handlers}
    >
      <svg
        ref={svg}
        class="road-strip"
        viewBox={`${left} 0 ${width} ${height}`}
        style={room ? { width: `${width * scale}px`, height: `${height * scale}px` } : undefined}
        role="group"
        aria-label="The road"
      >
        <rect class="chase-ground" x={left} y={0} width={width} height={height} />
        <rect class="chase-road" x={left} y={14} width={width} height={height - 22} />
        <line
          class="chase-dashes"
          x1={left}
          x2={left + width}
          y1={height / 2 + 4}
          y2={height / 2 + 4}
        />
        {strip.bands.map(({ text, x }) => (
          <text key={text} class="rs-band" x={x} y={11}>
            {text}
          </text>
        ))}
        {strip.units.map((unit) => (
          <RoadUnit
            key={unit.chip.id}
            unit={unit}
            cues={props.fx.cues}
            letters={strip.letters}
            braking={braking.has(unit.chip.id)}
            stamp={props.stamp}
            state={state}
            pick={(c) => (props.canPick(c) ? props.onPick : null)}
          />
        ))}
        {/* Drawn after every unit, so no neighbour's art covers a number. */}
        {strip.units.map((unit) => (
          <g
            key={unit.chip.id}
            class={`rs-unit rs-${unit.chip.side}`}
            style={{ transform: `translate(${unit.x}px, ${unit.y}px)` }}
          >
            {unitFx(unit, props.fx.numbers).map((fx) => (
              // Keyed by the step, so each step plays its flash and numbers afresh.
              <RoadFx
                key={`${fx.id}-${props.stamp}`}
                fx={fx}
                delay={flashDelay(props.fx.numbers.get(fx.id), fx.flash)}
              />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
