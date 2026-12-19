import { useLayoutEffect, useRef } from 'preact/hooks';
import { CombatArt, attacks } from './CombatArt.tsx';
import { useSettings } from '../settings-store.ts';
import { nameParts, token } from '../../render/chip-name.ts';
import { outOf, type FieldChip, type FieldSide } from '../../render/cwn-field.ts';
import { flash } from '../../render/fight-fx.ts';
import { flashDelay, type BattleEffects } from '../../render/fight-cues.ts';
import type { Band } from '../../rules/cwn/bands.ts';

const BAND_NAME: Record<Band, string> = {
  melee: 'Melee',
  close: 'Close',
  far: 'Far',
  extreme: 'Extreme',
};

/** Chips from full to the fewest letters (battle-density.css, `data-density`). */
const DENSITIES = ['full', 'compact', 'slim', 'name', 'token', 'tiny'];

/** Draws the chips as full as lets every one of them show, whoever joins the fight. */
function pack(field: HTMLElement) {
  for (const density of DENSITIES) {
    field.dataset.density = density;
    const fits = field.scrollHeight <= field.clientHeight + 1;
    if (fits && field.scrollWidth <= field.clientWidth + 1) return;
  }
}

/** One combatant: a button when it can be picked (to act, or as the target). */
function Chip(props: {
  chip: FieldChip;
  state: 'acting' | 'target' | null;
  fx: BattleEffects;
  batchKey: number;
  onPick: ((c: FieldChip) => void) | null;
}) {
  const { chip: c, state } = props;
  const level = c.health > 0.5 ? 'ok' : c.health > 0.25 ? 'hurt' : 'low';
  const numbers = props.fx.numbers.get(c.id);
  const cues = props.fx.cues.get(c.id);
  const hit = flash(numbers);
  const { owner, stem, no } = nameParts(c.name);
  const inner = (
    <>
      <svg
        class={c.vehicle ? 'bf-art bf-art-vehicle' : 'bf-art'}
        viewBox={c.vehicle ? '-46 -46 92 50' : '0 0 24 24'}
        aria-hidden="true"
      >
        <CombatArt key={props.batchKey} chip={c} cues={cues} />
      </svg>
      {attacks(cues)?.map(({ delay }, i) => (
        <span
          key={`attack-${props.batchKey}-${i}`}
          class="attack-mark"
          aria-hidden="true"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
      <span class="bf-name">
        {owner && <span class="bf-owner">{owner}</span>}
        <span class="bf-stem">{stem}</span>
        {no && <span> {no}</span>}
      </span>
      <span class="bf-token" aria-hidden="true">
        {token(c.name)}
      </span>
      <span class="bf-hp" aria-hidden="true">
        <span class={`bf-hp-${level}`} style={{ width: `${Math.round(c.health * 100)}%` }} />
      </span>
      <span class="bf-nums">
        {c.hp}/{c.maxHp}
        {c.status && <span class="bf-status"> · {c.status}</span>}
      </span>
      {c.tags.length > 0 && <span class="bf-tags">{c.tags.join(' · ')}</span>}
      {hit && (
        // Keyed by the batch, so each batch plays its flash and numbers afresh (fight-fx.css).
        <span
          class={`fx ${hit}`}
          style={{ animationDelay: `${flashDelay(numbers, hit)}s` }}
          key={props.batchKey}
          aria-hidden="true"
        >
          {numbers?.map((f, i) => (
            <span
              key={i}
              class={`float ${f.kind}`}
              style={{
                animationDelay: `${f.delay}s`,
                '--until-next': numbers[i + 1]
                  ? `${(numbers[i + 1]?.delay ?? 0) - (f.delay ?? 0)}s`
                  : undefined,
              }}
            >
              {f.text}
            </span>
          ))}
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
 * give them orders, or a foe to aim at it. The chips shrink until everyone fits; once they're
 * slim, foes out of the fight are only counted.
 */
export function BattleField(props: {
  party: FieldSide;
  enemy: FieldSide;
  actor: string | null;
  target: string | null;
  fx: BattleEffects;
  stamp: number;
  underground: boolean;
  canPick: (c: FieldChip) => boolean;
  onPick: (c: FieldChip) => void;
}) {
  const { flicker } = useSettings();
  const field = useRef<HTMLDivElement>(null);
  const repack = () => {
    if (field.current) pack(field.current);
  };
  useLayoutEffect(repack);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(repack);
    if (field.current) observer.observe(field.current);
    return () => observer.disconnect();
  }, []);
  const chip = (c: FieldChip) => (
    <Chip
      key={c.id}
      chip={c}
      state={c.id === props.actor ? 'acting' : c.id === props.target ? 'target' : null}
      fx={props.fx}
      batchKey={props.stamp}
      onPick={props.canPick(c) ? props.onPick : null}
    />
  );
  const side = (label: string, list: FieldSide, bands: readonly Band[]) => (
    <section class="bf-side" aria-label={label}>
      <h2>
        {label}
        {outOf(list) > 0 && <span> · {outOf(list)} out</span>}
      </h2>
      <div class="bf-bands">
        {bands.map((band) => (
          <div
            key={band}
            class={`bf-band bf-band-${band}`}
            style={{ '--units': list[band].length }}
          >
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
    <div ref={field} class="battle-field">
      <div class="bf" data-lamps={props.underground ? flicker : undefined}>
        {side('Your crew', props.party, ['far', 'close', 'melee'])}
        {side('Foes', props.enemy, ['melee', 'close', 'far'])}
      </div>
    </div>
  );
}
