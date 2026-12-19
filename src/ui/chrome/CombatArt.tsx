import type { FieldChip } from '../../render/cwn-field.ts';
import type { Cue } from '../../render/fight-cues.ts';
import { FIELD_ART, FIELD_TRIM, type FigureArt } from '../../render/field-art.ts';
import type { ChaseArt } from '../../render/chase-art.ts';
import { VehicleArt } from './VehicleArt.tsx';

/** The rider row or narrow chip still marks the attacker when there's no room for art. */
export function attacks(cues: Cue[] | undefined) {
  return cues?.filter((cue) => cue.kind === 'attack');
}

export function CombatArt({
  chip,
  cues,
  road,
}: {
  chip: FieldChip;
  cues: Cue[] | undefined;
  road?: boolean;
}) {
  const idle = chip.side === 'enemy' && !chip.out;
  const figure = chip.art as FigureArt;
  const motion = cues?.map(({ kind, delay }) => `blow-${kind} 260ms steps(5) ${delay}s`).join(',');
  return (
    <g class="blow" style={{ '--blows': motion }}>
      <g class={idle ? `idle idle-${chip.art}` : undefined}>
        {chip.vehicle ? (
          <VehicleArt art={chip.art as ChaseArt} flip={!road && chip.side === 'enemy'} />
        ) : (
          <>
            <path class={road ? 'rs-body' : 'bf-body'} d={FIELD_ART[figure]} />
            <path class="figure-trim" d={FIELD_TRIM[figure]} />
          </>
        )}
      </g>
    </g>
  );
}
