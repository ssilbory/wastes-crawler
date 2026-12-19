import type { ChaseArt } from '../../render/chase-art.ts';
import { shorten } from '../../render/chip-name.ts';
import type { FieldChip } from '../../render/cwn-field.ts';
import type { Cue } from '../../render/fight-cues.ts';
import { CombatArt, attacks } from './CombatArt.tsx';
import {
  chipBox,
  riderBox,
  unitBase,
  type Strip,
  type StripFx,
  type StripUnit,
} from '../../render/road-strip.ts';
import { RoadWake } from './VehicleArt.tsx';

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
export function RoadFx(props: { fx: StripFx; delay: number }) {
  const { box, floats } = props.fx;
  return (
    <g class={`fx fx-svg ${props.fx.flash}`} aria-hidden="true">
      <rect
        class="fx-box"
        style={{ animationDelay: `${props.delay}s` }}
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
      />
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

/** A vehicle and those aboard, or someone on foot, at their place on the road. */
export function RoadUnit(props: {
  unit: StripUnit;
  cues: ReadonlyMap<string, Cue[]>;
  letters: Strip['letters'];
  braking: boolean;
  stamp: number;
  /** " rs-acting", " rs-target", or nothing. */
  state: (id: string) => string;
  pick: (c: FieldChip) => ((c: FieldChip) => void) | null;
}) {
  const { state, pick, letters } = props;
  const { chip, riders, rows, x, y } = props.unit;
  const art = chip.vehicle ? (chip.art as ChaseArt) : null;
  const base = unitBase(chip);
  const box = chipBox(chip);
  const mark = (id: string, x: number, y: number, width: number) =>
    attacks(props.cues.get(id))?.map(({ delay }, i) => (
      <path
        key={`attack-${props.stamp}-${i}`}
        class="attack-mark"
        aria-hidden="true"
        d={`M${x} ${y}v10h3v-10Z M${x + width - 7} ${y}v10h3v-10Z`}
        style={{ animationDelay: `${delay}s` }}
      />
    ));
  return (
    <g
      class={`rs-unit rs-${chip.side}${chip.out ? ' rs-out' : ''}`}
      style={{ transform: `translate(${x}px, ${y}px)` }}
    >
      {art && !chip.out && (
        <g transform={`translate(0 ${base})`}>
          <RoadWake key={props.stamp} art={art} braking={props.braking} />
        </g>
      )}
      <g
        class={`rs-pick${state(chip.id)}`}
        {...pickable(chip, pick(chip), Boolean(state(chip.id)))}
      >
        <title>{chip.detail}</title>
        <rect class="rs-hit" x={box.x} y={box.y} width={box.width} height={box.height} />
        <text class="rs-name" y={10}>
          {shorten(chip.name, letters.name)}
        </text>
        {mark(chip.id, box.x + 2, 2, box.width)}
        <g transform={art ? `translate(0 ${base})` : `translate(-17 ${base - 32}) scale(1.4)`}>
          <CombatArt key={props.stamp} chip={chip} cues={props.cues.get(chip.id)} road />
        </g>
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
        const line = riderBox(chip, i, riders.length, rows);
        return (
          <g
            key={r.id}
            class={`rs-pick rs-rider${r.out ? ' rs-out' : ''}${state(r.id)}`}
            {...pickable(r, pick(r), Boolean(state(r.id)))}
          >
            <title>{r.detail}</title>
            <rect class="rs-hit" x={line.x} y={line.y} width={line.width} height={line.height} />
            {mark(r.id, line.x + 2, line.y + 2, line.width)}
            <text x={line.x + line.width / 2} y={line.y + 11}>
              {r.tags.includes('driving') ? '⊙ ' : ''}
              {shorten(r.name, letters.rider)} {r.hp}/{r.maxHp}
              {r.status ? ` ${r.status}` : ''}
            </text>
          </g>
        );
      })}
    </g>
  );
}
