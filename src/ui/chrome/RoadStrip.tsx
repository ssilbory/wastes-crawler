import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ChaseArt } from '../../render/chase-art.ts';
import { RoadWake, VehicleArt } from './VehicleArt.tsx';
import type { FieldChip, FieldSide } from '../../render/cwn-field.ts';
import { FIELD_ART, FIELD_TRIM } from '../../render/field-art.ts';
import type { Float } from '../../render/fight-fx.ts';
import {
  chipBox,
  riderBox,
  roadStrip,
  STRIP_X,
  unitBase,
  unitFx,
  type StripFx,
} from '../../render/road-strip.ts';
import type { Band } from '../../rules/cwn/bands.ts';

const BAND_NAME: Record<Band, string> = {
  melee: 'Melee',
  close: 'Close',
  far: 'Far',
  extreme: 'Extreme',
};

/** Something on the strip that can be clicked, and reached with the keyboard. */
function pickable(chip: FieldChip, onPick: ((c: FieldChip) => void) | null, selected: boolean) {
  if (!onPick) return {};
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': chip.detail,
    'aria-pressed': selected,
    onClick: () => onPick(chip),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPick(chip);
      }
    },
  };
}

const hpLevel = (health: number) => (health > 0.5 ? 'ok' : health > 0.25 ? 'hurt' : 'low');

/** One combatant's flash and numbers, as BattleField shows them (fight-fx.css). */
function Fx(props: { fx: StripFx }) {
  const { box, floats } = props.fx;
  return (
    <g class={`fx fx-svg ${props.fx.flash}`} aria-hidden="true">
      <rect class="fx-box" x={box.x} y={box.y} width={box.width} height={box.height} />
      {floats.map((f, i) => (
        <text
          key={i}
          class={`float ${f.kind}`}
          x={f.x}
          y={f.y}
          style={{ animationDelay: `${f.delay}s`, textAnchor: f.anchor }}
        >
          {f.text}
        </text>
      ))}
    </g>
  );
}

/**
 * A road fight drawn as the chase strip (Sam's ask, 2026-11-29): the vehicles by range band on
 * the road, the crew in front, riders listed under their vehicle. Click a vehicle or someone on
 * foot to aim at it, or one of the crew to give them orders.
 */
export function RoadStrip(props: {
  party: FieldSide;
  enemy: FieldSide;
  actor: string | null;
  target: string | null;
  /** Numbers to float up off each combatant from the last step; `stamp` keys that step. */
  floats: ReadonlyMap<string, Float[]>;
  stamp: number;
  canPick: (c: FieldChip) => boolean;
  onPick: (c: FieldChip) => void;
}) {
  const strip = roadStrip(props.party, props.enemy);
  const { width, height } = strip;
  const svg = useRef<SVGSVGElement>(null);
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
  useLayoutEffect(() => {
    const field = svg.current?.parentElement;
    if (!field || !svg.current || field.scrollWidth <= field.clientWidth) return;
    const selected = props.target ?? props.actor;
    const unit = strip.units.find(
      ({ chip, riders }) => chip.id === selected || riders.some((r) => r.id === selected),
    );
    if (!unit) return;
    const x = (unit.x / width) * svg.current.clientWidth;
    if (x < field.scrollLeft + 52 || x > field.scrollLeft + field.clientWidth - 52)
      field.scrollLeft = x - field.clientWidth / 2;
  }, [props.actor, props.target, props.stamp]);
  const state = (id: string) =>
    id === props.actor ? ' rs-acting' : id === props.target ? ' rs-target' : '';
  const pick = (c: FieldChip) => (props.canPick(c) ? props.onPick : null);
  return (
    <svg
      ref={svg}
      class="road-strip"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="The road"
    >
      <rect class="chase-ground" x={0} y={0} width={width} height={height} />
      <rect class="chase-road" x={0} y={14} width={width} height={height - 22} />
      <line class="chase-dashes" x1={0} x2={width} y1={height / 2 + 4} y2={height / 2 + 4} />
      <text class="rs-band" x={width / 2} y={11}>
        Melee
      </text>
      {(['party', 'enemy'] as const).flatMap((side) =>
        (['close', 'far', 'extreme'] as const).map((band) => (
          <text key={`${side}-${band}`} class="rs-band" x={STRIP_X[side][band]} y={11}>
            {side === 'party' ? '' : '‹ '}
            {BAND_NAME[band]}
            {side === 'party' ? ' ›' : ''}
          </text>
        )),
      )}
      {strip.units.map(({ chip, riders, x, y }) => {
        const art = chip.vehicle ? (chip.art as ChaseArt) : null;
        const base = unitBase(chip);
        const box = chipBox(chip);
        return (
          <g
            key={chip.id}
            class={`rs-unit rs-${chip.side}${chip.out ? ' rs-out' : ''}`}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            {art && !chip.out && (
              <g transform={`translate(0 ${base})`}>
                <RoadWake key={props.stamp} art={art} braking={braking.has(chip.id)} />
              </g>
            )}
            <g
              class={`rs-pick${state(chip.id)}`}
              {...pickable(chip, pick(chip), Boolean(state(chip.id)))}
            >
              <title>{chip.detail}</title>
              <rect class="rs-hit" x={box.x} y={box.y} width={box.width} height={box.height} />
              <text class="rs-name" y={10}>
                {chip.name}
              </text>
              {art ? (
                <g transform={`translate(0 ${base})`}>
                  <VehicleArt art={art} />
                </g>
              ) : (
                <g transform={`translate(-17 ${base - 32}) scale(1.4)`}>
                  <path class="rs-body" d={FIELD_ART[chip.art as keyof typeof FIELD_ART]} />
                  <path class="figure-trim" d={FIELD_TRIM[chip.art as keyof typeof FIELD_ART]} />
                </g>
              )}
              {state(chip.id) && (
                <path
                  class="rs-brackets"
                  d={`M-43 20v-6h7M43 20v-6h-7M-43 ${base}v6h7M43 ${base}v6h-7`}
                />
              )}
              <rect class="rs-hp-back" x={-36} y={base + 4} width={72} height={5} />
              <rect
                class={`rs-hp rs-hp-${hpLevel(chip.health)}`}
                x={-36}
                y={base + 4}
                width={72 * chip.health}
                height={5}
              />
              <text class="rs-nums" y={base + 20}>
                {chip.hp}/{chip.maxHp}
                {chip.status ? ` ${chip.status}` : ''}
              </text>
            </g>
            {riders.map((r, i) => {
              const line = riderBox(chip, i);
              return (
                <g
                  key={r.id}
                  class={`rs-pick rs-rider${r.out ? ' rs-out' : ''}${state(r.id)}`}
                  {...pickable(r, pick(r), Boolean(state(r.id)))}
                >
                  <title>{r.detail}</title>
                  <rect
                    class="rs-hit"
                    x={line.x}
                    y={line.y}
                    width={line.width}
                    height={line.height}
                  />
                  <text y={line.y + 11}>
                    {r.tags.includes('driving') ? '⊙ ' : ''}
                    {r.name} {r.hp}/{r.maxHp}
                    {r.status ? ` ${r.status}` : ''}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      {/* Drawn after every unit, so no neighbour's art covers a number. */}
      {strip.units.map(({ chip, riders, x, y, floatSide }) => (
        <g
          key={chip.id}
          class={`rs-unit rs-${chip.side}`}
          style={{ transform: `translate(${x}px, ${y}px)` }}
        >
          {unitFx({ chip, riders, floatSide }, props.floats).map((fx) => (
            // Keyed by the step, so each step plays its flash and numbers afresh.
            <Fx key={`${fx.id}-${props.stamp}`} fx={fx} />
          ))}
        </g>
      ))}
    </svg>
  );
}
