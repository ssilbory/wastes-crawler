import { CHASE_ART } from '../../render/chase-art.ts';
import type { FieldChip, FieldSide } from '../../render/cwn-field.ts';
import { FIELD_ART } from '../../render/field-art.ts';
import { roadStrip, STRIP_X } from '../../render/road-strip.ts';
import type { Band } from '../../rules/cwn/bands.ts';

const BAND_NAME: Record<Band, string> = {
  melee: 'Melee',
  close: 'Close',
  far: 'Far',
  extreme: 'Extreme',
};

/** Something on the strip that can be clicked, and reached with the keyboard. */
function pickable(chip: FieldChip, onPick: ((c: FieldChip) => void) | null) {
  if (!onPick) return {};
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': chip.detail,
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
  changes: Record<string, number>;
  stamp: number;
  canPick: (c: FieldChip) => boolean;
  onPick: (c: FieldChip) => void;
}) {
  const strip = roadStrip(props.party, props.enemy);
  const { width, height } = strip;
  const state = (id: string) =>
    id === props.actor ? ' rs-acting' : id === props.target ? ' rs-target' : '';
  const pick = (c: FieldChip) => (props.canPick(c) ? props.onPick : null);
  const change = (id: string, x: number, y: number) => {
    const n = props.changes[id];
    return n === undefined ? null : (
      <text
        key={`${id}-${props.stamp}`}
        class={`rs-change ${n < 0 ? 'rs-loss' : 'rs-gain'}`}
        x={x}
        y={y}
      >
        {n > 0 ? `+${n}` : `−${-n}`}
      </text>
    );
  };
  return (
    <svg class="road-strip" viewBox={`0 0 ${width} ${height}`} role="group" aria-label="The road">
      <rect class="chase-ground" x={0} y={0} width={width} height={height} />
      <rect class="chase-road" x={0} y={14} width={width} height={height - 22} />
      <line class="chase-dashes" x1={0} x2={width} y1={height / 2 + 4} y2={height / 2 + 4} />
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
        const art = chip.vehicle ? CHASE_ART[chip.art as keyof typeof CHASE_ART] : null;
        const base = art ? 54 : 42;
        return (
          <g
            key={chip.id}
            class={`rs-unit rs-${chip.side}${chip.out ? ' rs-out' : ''}`}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <g class={`rs-pick${state(chip.id)}`} {...pickable(chip, pick(chip))}>
              <title>{chip.detail}</title>
              <rect class="rs-hit" x={-48} y={0} width={96} height={base + 12} />
              <text class="rs-name" y={10}>
                {chip.name}
              </text>
              {art ? (
                <g transform={`translate(0 ${base})`}>
                  <path class="rs-body" d={art.body} />
                  <path class="rs-wheels" d={art.wheels} />
                </g>
              ) : (
                <path
                  class="rs-body"
                  transform={`translate(-17 ${base - 32}) scale(1.4)`}
                  d={FIELD_ART[chip.art as keyof typeof FIELD_ART]}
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
            {riders.map((r, i) => (
              <g
                key={r.id}
                class={`rs-pick rs-rider${r.out ? ' rs-out' : ''}${state(r.id)}`}
                {...pickable(r, pick(r))}
              >
                <title>{r.detail}</title>
                <text y={base + 36 + i * 15}>
                  {r.tags.includes('driving') ? '⊙ ' : ''}
                  {r.name} {r.hp}/{r.maxHp}
                  {r.status ? ` ${r.status}` : ''}
                </text>
              </g>
            ))}
            {change(chip.id, 50, 26)}
            {riders.map((r, i) => change(r.id, 56, base + 36 + i * 15))}
          </g>
        );
      })}
    </svg>
  );
}
