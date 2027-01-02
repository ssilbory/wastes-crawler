import type { SlotView } from '../../render/arena-view.ts';
import { fighterToken, placeParts } from '../../render/chip-name.ts';
import { flash } from '../../render/fight-fx.ts';
import type { BattleEffects } from '../../render/fight-cues.ts';
import { hpLevel } from '../../render/hp-level.ts';
import type { Reach } from '../../render/fight-reach.ts';
import { targetKeys } from './TargetPicker.tsx';
import { Figure } from './Figure.tsx';

/** The odds against a target: "55%", and all there is to say of them. */
export interface Note {
  chance: string;
  text: string;
}

/** A fighter's card. How much of it shows is up to the field (field-density.css). */
export function Slot(props: {
  slot: SlotView | null;
  far: boolean;
  active: boolean;
  target: boolean;
  aimed: boolean | undefined;
  onConfirm: (() => void) | undefined;
  changed: boolean;
  effects: BattleEffects | undefined;
  batchKey: number;
  note: Note | undefined;
  reach: Reach | undefined;
  onPick?: ((id: string) => void) | undefined;
}) {
  const { slot } = props;
  if (!slot) return <div class="slot empty" aria-hidden="true" />;
  const signal = props.effects?.signals?.get(slot.id);
  const cues = props.effects?.cues.get(slot.id);
  const numbers = props.effects?.numbers.get(slot.id);
  const { stem, place } = placeParts(slot.label);
  const classes = [
    'slot',
    slot.gone ? 'gone' : '',
    // A crowded field hides the fallen, but not while one is a target or shows its last hit.
    slot.gone && (props.target || numbers) ? 'kept' : '',
    slot.status === 'dying' || slot.status === 'stable' ? 'down' : '',
    props.active ? 'active' : '',
    props.target ? 'target' : '',
    props.aimed ? 'aimed' : '',
    props.changed ? 'changed' : '',
    props.reach ? `reach-${props.reach}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const animations =
    cues?.map(({ kind, delay }) => `strike-${kind} 240ms var(--pace) ${delay}s`) ?? [];
  // Later animations own the transform during a blow. The idle cycle continues underneath.
  if (slot.idle) {
    const { pose, offset } = slot.idle;
    animations.unshift(`idle-${pose} var(--${pose}-cycle) var(--idle-pace) -${offset}ms infinite`);
  }
  const motion = animations.join(',') || undefined;
  const down = slot.status === 'dying' || slot.status === 'stable' || slot.status === 'dead';
  const body = (
    <>
      {slot.figure && (
        <Figure
          key={cues ? props.batchKey : undefined}
          figure={slot.figure}
          down={down}
          far={props.far}
        />
      )}
      {signal && (
        <span
          key={'resolution-' + props.batchKey}
          class={'resolution ' + signal}
          aria-hidden="true"
        />
      )}
      {cues?.map(
        ({ kind, delay }, i) =>
          kind === 'attack' && (
            <span
              class="strike-mark"
              aria-hidden="true"
              key={`mark-${props.batchKey}-${i}`}
              style={{ animationDelay: `${delay}s` }}
            />
          ),
      )}
      {numbers?.map((f, i) => {
        const delay = f.delay ?? 0;
        const next = numbers[i + 1]?.delay;
        return (
          <span
            class={`fx ${flash([f])}`}
            key={`result-${props.batchKey}-${i}`}
            aria-hidden="true"
            style={{
              '--land': `${delay}s`,
              '--until-next': next === undefined ? undefined : `${next - delay}s`,
            }}
          >
            <span class={`float ${f.kind}`}>{f.text}</span>
          </span>
        );
      })}
      <span class="fighter-name">
        {props.active && <span class="acting" role="img" aria-label="Current turn" />}
        {slot.ally && <span class="ally-flag" role="img" aria-label="Ally" title="Ally" />}
        <span class="slot-name" title={slot.label} data-token={fighterToken(slot.label)}>
          <span class="name-stem">{stem}</span>
          {place && ' '}
          {place && (
            <span class="name-place">
              <span class="name-brace">[</span>
              {place.slice(1, -1)}
              <span class="name-brace">]</span>
            </span>
          )}
        </span>
      </span>
      {/* Kept with nothing to say, so picking an attack never changes a card's height. */}
      <span class="slot-says">
        {props.reach && (
          <span class="reach-tag">{props.reach === 'melee' ? 'in reach' : 'in range'}</span>
        )}
        {props.note && (
          <span class="odds">
            {props.note.chance}
            <span class="odds-words"> to hit</span>
          </span>
        )}
      </span>
      <span class={`hp-bar ${hpLevel(slot.hpPercent)}`} aria-hidden="true">
        <span style={{ width: `${slot.hpPercent}%` }} />
      </span>
      <span class="slot-stats">
        <span>
          <span class="stat-word">HP </span>
          {Math.max(0, slot.hp)}/{slot.maxHp}
        </span>{' '}
        <span class="stat-ac">AC {slot.ac}</span>
      </span>
      {slot.conditions.length > 0 && (
        <span class="conditions">
          {slot.conditions.map((c) => (
            <span key={c} class="chip">
              {c}
            </span>
          ))}
        </span>
      )}
    </>
  );
  return props.target && props.onPick ? (
    <button
      type="button"
      class={classes}
      data-slot={slot.id}
      style={{ '--motion': motion }}
      aria-label={`Target ${slot.label}${props.note ? `, ${props.note.text}` : ''}`}
      aria-current={props.active ? 'step' : undefined}
      title={props.note?.text}
      aria-pressed={props.aimed}
      onFocus={() => {
        if (props.aimed !== undefined) props.onPick?.(slot.id);
      }}
      onKeyDown={(e) => {
        if (props.aimed && props.onConfirm) targetKeys(e, props.onConfirm);
      }}
      onClick={() => props.onPick?.(slot.id)}
    >
      {body}
    </button>
  ) : (
    <div
      class={classes}
      data-slot={slot.id}
      aria-current={props.active ? 'step' : undefined}
      style={{ '--motion': motion }}
    >
      {body}
    </div>
  );
}
