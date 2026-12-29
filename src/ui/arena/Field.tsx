import { slotFighters, type SideView, type SlotView } from '../../render/arena-view.ts';
import { flash } from '../../render/fight-fx.ts';
import type { BattleEffects } from '../../render/fight-cues.ts';
import { logLines, type LogFilter } from '../../render/fight-log.ts';
import { hpLevel } from '../../render/hp-level.ts';
import type { Reach } from '../../render/fight-reach.ts';
import type { SideId } from '../../game/combat/types.ts';
import { useState } from 'preact/hooks';
import { targetKeys } from './TargetPicker.tsx';
import { Figure } from './Figure.tsx';

interface FieldProps {
  /** The far side, drawn on top with its front row nearest the middle. */
  far: SideView;
  /** The near side, drawn below with its front row on top. */
  near: SideView;
  /** Whose turn it is. */
  activeId?: string | null;
  /** Slots that can be picked as the current command's target. */
  targetIds?: ReadonlySet<string>;
  highlighted?: ReadonlySet<string>;
  aiming?: boolean;
  onConfirm?: () => void;
  /** Slots changed by the last batch of turns. */
  changedIds?: ReadonlySet<string>;
  /** Attacker and target cues from the last batch of turns. */
  effects: BattleEffects | undefined;
  batchKey?: number;
  /** A line under each target's name, such as the odds of the attack chosen. */
  notes?: ReadonlyMap<string, string>;
  /** The foes the acting combatant can strike, in melee or only at range. */
  reach?: ReadonlyMap<string, Reach> | undefined;
  onPick?: (id: string) => void;
  /** Only the near side: no foes to draw, as when tending a trap's fallen. */
  nearOnly?: boolean;
}

function Slot(props: {
  slot: SlotView | null;
  far: boolean;
  active: boolean;
  target: boolean;
  aimed: boolean | undefined;
  onConfirm: (() => void) | undefined;
  changed: boolean;
  effects: BattleEffects | undefined;
  batchKey: number;
  note: string | undefined;
  reach: Reach | undefined;
  onPick?: ((id: string) => void) | undefined;
}) {
  const { slot } = props;
  if (!slot) return <div class="slot empty" aria-hidden="true" />;
  const classes = [
    'slot',
    slot.gone ? 'gone' : '',
    slot.status === 'dying' || slot.status === 'stable' ? 'down' : '',
    props.active ? 'active' : '',
    props.target ? 'target' : '',
    props.aimed ? 'aimed' : '',
    props.changed ? 'changed' : '',
    props.reach ? `reach-${props.reach}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const signal = props.effects?.signals?.get(slot.id);
  const cues = props.effects?.cues.get(slot.id);
  const numbers = props.effects?.numbers.get(slot.id);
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
        <span class="slot-name" title={slot.label}>
          {slot.label}
        </span>
      </span>
      {props.reach && (
        <span class="reach-tag">{props.reach === 'melee' ? 'in reach' : 'in range'}</span>
      )}
      {props.note && <span class="odds">{props.note}</span>}
      <span class={`hp-bar ${hpLevel(slot.hpPercent)}`} aria-hidden="true">
        <span style={{ width: `${slot.hpPercent}%` }} />
      </span>
      <span class="slot-stats">
        <span>
          HP {Math.max(0, slot.hp)}/{slot.maxHp}
        </span>{' '}
        <span>AC {slot.ac}</span>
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
      aria-label={`Target ${slot.label}${props.note ? `, ${props.note}` : ''}`}
      aria-current={props.active ? 'step' : undefined}
      title={props.note}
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

type SideProps = Omit<FieldProps, 'far' | 'near'> & { view: SideView; isFar: boolean };

function Side(props: SideProps) {
  const rows = props.view.rows.map((row, index) => ({ row, index }));
  const ordered = props.isFar ? [...rows].reverse() : rows;
  return (
    <section class={`side ${props.isFar ? 'far' : 'near'}`} aria-label={props.view.title}>
      <h3>{props.view.title}</h3>
      {ordered.map(({ row, index }) => (
        <div class="field-row" key={index}>
          <span class="row-name">{props.view.rowNames[index]}</span>
          <div class="slots" style={{ '--columns': row.length }}>
            {row.map((slot, column) => {
              const one = (s: SlotView | null, key: string) => (
                <Slot
                  key={key}
                  slot={s}
                  far={props.isFar}
                  active={s !== null && s.id === props.activeId}
                  aimed={props.aiming && s ? props.highlighted?.has(s.id) : undefined}
                  onConfirm={props.onConfirm}
                  target={s !== null && (props.targetIds?.has(s.id) ?? false)}
                  changed={s !== null && (props.changedIds?.has(s.id) ?? false)}
                  effects={props.effects}
                  batchKey={props.batchKey ?? 0}
                  note={s && props.targetIds?.has(s.id) ? props.notes?.get(s.id) : undefined}
                  reach={s ? props.reach?.get(s.id) : undefined}
                  onPick={props.onPick}
                />
              );
              const key = slot?.id ?? `empty-${column}`;
              return slot && (slot.mount || slot.shared) ? (
                <div class="slot-stack" key={key}>
                  {slotFighters(slot).map((s) => one(s, s.id))}
                </div>
              ) : (
                one(slot, key)
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

export function Field(props: FieldProps) {
  return (
    <div class="battlefield">
      {!props.nearOnly && <Side {...props} view={props.far} isFar={true} />}
      <Side {...props} view={props.near} isFar={false} />
    </div>
  );
}

/**
 * The fight so far, newest line first, so it reads from the top of its scrolling box. With
 * `sides`, it can show only the lines from one side's turns (src/render/fight-log.ts).
 */
export function BattleLog(props: {
  lines: readonly string[];
  from: number;
  sides?: readonly (SideId | null)[] | null;
  /** Each side's name for its filter, such as "The party". */
  names?: Record<SideId, string>;
}) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const filters: [LogFilter, string][] = [
    ['all', 'All'],
    ['party', props.names?.party ?? 'The party'],
    ['enemy', props.names?.enemy ?? 'The enemy'],
  ];
  return (
    <section class="log" aria-label="Battle log">
      <h3>Log</h3>
      {props.sides && (
        <div class="log-filters" role="group" aria-label="Show the turns of">
          {filters.map(([f, label]) => (
            <button
              key={f}
              type="button"
              class="secondary"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {/* New turns are read out as they land; the filters only hide lines. */}
      <ol role="log" aria-live="polite">
        {logLines(props.lines, props.sides ?? null, filter)
          .map((l) => (
            <li key={l.index} class={l.index >= props.from ? 'new' : undefined}>
              {l.text}
            </li>
          ))
          .reverse()}
      </ol>
    </section>
  );
}
