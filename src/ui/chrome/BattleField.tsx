import { CHASE_ART } from '../../render/chase-art.ts';
import type { FieldArt, FieldChip, FieldSide } from '../../render/cwn-field.ts';
import { FIELD_ART } from '../../render/field-art.ts';
import type { Band } from '../../rules/cwn/bands.ts';

const BAND_NAME: Record<Band, string> = {
  melee: 'Melee',
  close: 'Close',
  far: 'Far',
  extreme: 'Extreme',
};

function Art(props: { art: FieldArt; flip: boolean }) {
  if (props.art in FIELD_ART) {
    return (
      <svg class="bf-art" viewBox="0 0 24 24" aria-hidden="true">
        <path class="bf-body" d={FIELD_ART[props.art as keyof typeof FIELD_ART]} />
      </svg>
    );
  }
  const art = CHASE_ART[props.art as keyof typeof CHASE_ART];
  return (
    <svg class="bf-art bf-art-vehicle" viewBox="-46 -46 92 50" aria-hidden="true">
      <g transform={props.flip ? 'scale(-1,1)' : undefined}>
        <path class="bf-body" d={art.body} />
        <path class="bf-wheels" d={art.wheels} />
      </g>
    </svg>
  );
}

/** One combatant: a button when it can be picked (to act, or as the target). */
function Chip(props: {
  chip: FieldChip;
  state: 'acting' | 'target' | null;
  change: number | undefined;
  onPick: ((c: FieldChip) => void) | null;
}) {
  const { chip: c, state, change } = props;
  const level = c.health > 0.5 ? 'ok' : c.health > 0.25 ? 'hurt' : 'low';
  const inner = (
    <>
      <Art art={c.art} flip={c.side === 'enemy'} />
      <span class="bf-name">{c.name}</span>
      <span class="bf-hp" aria-hidden="true">
        <span class={`bf-hp-${level}`} style={{ width: `${Math.round(c.health * 100)}%` }} />
      </span>
      <span class="bf-nums">
        {c.hp}/{c.maxHp}
        {c.status ? ` · ${c.status}` : ''}
      </span>
      {c.tags.length > 0 && <span class="bf-tags">{c.tags.join(' · ')}</span>}
      {change !== undefined && (
        <span class={`bf-change ${change < 0 ? 'bf-loss' : 'bf-gain'}`}>
          {change > 0 ? `+${change}` : `−${-change}`}
        </span>
      )}
    </>
  );
  const cls = `bf-chip bf-${c.side}${c.vehicle ? ' bf-vehicle' : ''}${c.out ? ' bf-out' : ''}${state ? ` bf-${state}` : ''}`;
  if (!props.onPick) {
    return (
      <div class={cls} title={c.detail}>
        {inner}
      </div>
    );
  }
  const onPick = props.onPick;
  return (
    <button
      type="button"
      class={cls}
      title={c.detail}
      aria-pressed={state !== null}
      onClick={() => onPick(c)}
    >
      {inner}
    </button>
  );
}

/**
 * The fight laid out (Sam's ask, 2026-11-29): the crew on the left and the foes on the right, each
 * by range band with melee in the middle, vehicles holding their riders. Click one of the crew to
 * give them orders, or a foe to aim at it.
 */
export function BattleField(props: {
  party: FieldSide;
  enemy: FieldSide;
  actor: string | null;
  target: string | null;
  changes: Record<string, number>;
  canPick: (c: FieldChip) => boolean;
  onPick: (c: FieldChip) => void;
}) {
  const chip = (c: FieldChip) => (
    <Chip
      key={c.id}
      chip={c}
      state={c.id === props.actor ? 'acting' : c.id === props.target ? 'target' : null}
      change={props.changes[c.id]}
      onPick={props.canPick(c) ? props.onPick : null}
    />
  );
  const side = (label: string, list: FieldSide, bands: readonly Band[]) => (
    <section class={`bf-side`} aria-label={label}>
      <h2>{label}</h2>
      <div class="bf-bands">
        {bands.map((band) => (
          <div key={band} class={`bf-band bf-band-${band}`}>
            <h3>{BAND_NAME[band]}</h3>
            {list[band].map((u) => (
              <div key={u.chip.id} class={u.riders.length > 0 ? 'bf-unit bf-carrier' : 'bf-unit'}>
                {chip(u.chip)}
                {u.riders.length > 0 && <div class="bf-riders">{u.riders.map(chip)}</div>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
  return (
    <div class="bf">
      {side('Your crew', props.party, ['far', 'close', 'melee'])}
      {side('Foes', props.enemy, ['melee', 'close', 'far'])}
    </div>
  );
}
