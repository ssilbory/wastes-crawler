import { useLayoutEffect, useRef } from 'preact/hooks';
import { slotFighters, type SideView, type SlotView } from '../../render/arena-view.ts';
import type { BattleEffects } from '../../render/fight-cues.ts';
import type { Reach } from '../../render/fight-reach.ts';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { fitDensity } from '../fit-density.ts';
import { Slot, type Note } from './Slot.tsx';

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
  /** The odds against each target of the attack chosen. */
  notes?: ReadonlyMap<string, Note>;
  /** The foes the acting combatant can strike, in melee or only at range. */
  reach?: ReadonlyMap<string, Reach> | undefined;
  /** `small` says the card is too small to be sure it was the one meant. */
  onPick?: (id: string, small: boolean) => void;
  /** Only the near side: no foes to draw, as when tending a trap's fallen. */
  nearOnly?: boolean;
}

type SideProps = Omit<FieldProps, 'far' | 'near' | 'onPick'> & {
  view: SideView;
  isFar: boolean;
  onPick?: ((id: string) => void) | undefined;
};

/** A crowded field hides the fallen, but not while one is a target or shows its last hit. */
const isKept = (id: string, field: Pick<FieldProps, 'targetIds' | 'effects'>) =>
  !!(field.targetIds?.has(id) || field.effects?.numbers.has(id));

function Side(props: SideProps) {
  const rows = props.view.rows.map((row, index) => ({ row, index }));
  const ordered = props.isFar ? [...rows].reverse() : rows;
  const fighters = (row: SideView['rows'][number]) =>
    row.flatMap((slot) => (slot ? slotFighters(slot) : []));
  const fallen = props.view.rows.flatMap(fighters).filter((s) => s.gone);
  const out = fallen.length;
  // Its cell is the room a hidden card leaves.
  const hidden = fallen.some((s) => !isKept(s.id, props));
  return (
    <section
      class={`side ${props.isFar ? 'far' : 'near'}${props.view.formation ? ' formation' : ''}`}
      aria-label={props.view.title}
    >
      <h3>
        {props.view.title}
        {out > 0 && <span class="side-out"> · {out} out of the fight</span>}
      </h3>
      <div class="side-rows">
        {ordered.map(({ row, index }) => (
          <div
            class="field-row"
            key={index}
            style={{
              '--row': `'${props.view.rowNames[index]?.slice(0, 1)}'`,
              '--fighters': Math.max(
                1,
                fighters(row).filter((s) => !props.isFar || !s.gone).length,
              ),
            }}
          >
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
        {hidden && (
          <span class="side-tally" aria-hidden="true">
            {out} out
          </span>
        )}
      </div>
    </section>
  );
}

/** How full the cards are (field-density.css), the fullest first. Only a phone goes without pictures. */
const DENSITIES = ['full', 'filled', 'compact', 'slim', 'token'];
const SMALL = ['token', 'name', 'tiny'];
const PHONE_DENSITIES = [...DENSITIES, 'name', 'tiny'];

/**
 * Both sides, each fighter's card as full as lets every one of them show. Picking an order never
 * changes how full, unless it brings one of the fallen back as a target.
 */
export function Field(props: FieldProps) {
  const field = useRef<HTMLDivElement>(null);
  const phone = onPhone(useFightLayout());
  const sides = props.nearOnly ? [props.near] : [props.far, props.near];
  const cards = sides.flatMap((side) =>
    side.rows.flatMap((row) => row.flatMap((slot) => (slot ? slotFighters(slot) : []))),
  );
  const shown = cards.map((c) => `${c.id} ${c.conditions.join()} ${c.gone && isKept(c.id, props)}`);
  const pack = useRef(() => {});
  pack.current = () => {
    const el = field.current;
    if (!el) return;
    const steps = phone ? PHONE_DENSITIES : DENSITIES;
    // Not scrollHeight: a figure's steps and rising numbers reach past the cards.
    const inner = el.firstElementChild as HTMLElement;
    fitDensity(el, 'cards', steps, () => inner.offsetHeight <= el.clientHeight);
  };
  useLayoutEffect(() => pack.current(), [phone, shown.join('\n')]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => pack.current());
    if (field.current) observer.observe(field.current);
    void document.fonts.ready.then(() => pack.current());
    return () => observer.disconnect();
  }, []);
  const { onPick } = props;
  const pick =
    onPick && ((id: string) => onPick(id, SMALL.includes(field.current?.dataset.cards ?? '')));
  return (
    <div class="battlefield" ref={field}>
      <div class="field-sides">
        {!props.nearOnly && <Side {...props} onPick={pick} view={props.far} isFar={true} />}
        <Side {...props} onPick={pick} view={props.near} isFar={false} />
      </div>
    </div>
  );
}
