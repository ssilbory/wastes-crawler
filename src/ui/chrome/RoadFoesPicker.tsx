import { roadGangs, type RoadFoes } from '../../game/cwn/wastes/road-skirmish.ts';
import { vehicleStats } from '../../game/cwn/vehicles.ts';
import { Select } from '../builder/Field.tsx';
import { wastesCtx as ctx } from './data.ts';
import { RigDesigner } from './RigDesigner.tsx';
import './rig-forms.css';

/** Foe vehicles run on the ground, as the rig does: motorcycles too. */
export const FOE_MODELS = ['motorcycle', ...ctx.rules.vehicles.rigBudget.models];
const gangs = roadGangs(ctx);
const riders = [
  ...ctx.data.npcs.map((n) => ({ value: `npc:${n.id}`, label: n.name })),
  ...ctx.content.creatures.map((c) => ({ value: `creature:${c.id}`, label: c.name })),
];
const key = (g: RoadFoes) =>
  JSON.stringify([g.kind, g.id, g.ride.model, g.ride.crew, g.ride.fittings, g.ride.weapons]);
/** Which road gang a group is, if it's one as it stands (any number of vehicles). */
const gangOf = (g: RoadFoes) => {
  const at = gangs.findIndex((x) => key(x.foes) === key(g));
  return at < 0 ? '' : String(at);
};
const crewOf = (g: RoadFoes) => vehicleStats(ctx.data, ctx.rules.vehicles, g.ride).crew;

/**
 * One group of foe vehicles for a road skirmish (Sam's call): start from a wastes road gang, or
 * build it, choosing who rides, how many vehicles, how many aboard each, and the vehicle itself.
 */
export function RoadFoesPicker(props: {
  n: number;
  group: RoadFoes;
  onChange: (g: RoadFoes) => void;
  onRemove: () => void;
}) {
  const { n, group: g, onChange } = props;
  return (
    <fieldset class="road-foes">
      <legend>Foe vehicles {n}</legend>
      <div class="road-foes-grid">
        <Select
          label={`Road gang (${n})`}
          placeholder="Build your own"
          value={gangOf(g)}
          options={gangs.map((x, i) => ({ value: String(i), label: x.label }))}
          onChange={(v) => {
            const gang = gangs[Number(v)];
            if (gang) onChange({ ...gang.foes, count: g.count });
          }}
        />
        <Select
          label={`Who rides (${n})`}
          value={`${g.kind}:${g.id}`}
          options={riders}
          onChange={(v) => {
            const [kind, id] = v.split(':') as [RoadFoes['kind'], string];
            if (id) onChange({ ...g, kind, id });
          }}
        />
        <Select
          label={`Vehicles (${n})`}
          value={String(g.count)}
          options={[1, 2, 3, 4, 5, 6].map((x) => ({ value: String(x), label: String(x) }))}
          onChange={(v) => v !== '' && onChange({ ...g, count: Number(v) })}
        />
        <Select
          label={`Aboard each (${n})`}
          value={String(g.ride.crew)}
          options={Array.from({ length: crewOf(g) }, (_, i) => ({
            value: String(i + 1),
            label: String(i + 1),
          }))}
          onChange={(v) => v !== '' && onChange({ ...g, ride: { ...g.ride, crew: Number(v) } })}
        />
      </div>
      <RigDesigner
        ctx={ctx}
        legend={`Their vehicle (${n})`}
        models={FOE_MODELS}
        stock={false}
        design={g.ride}
        onChange={(d) => {
          const ride = { ...d, crew: g.ride.crew };
          const room = vehicleStats(ctx.data, ctx.rules.vehicles, ride).crew;
          onChange({ ...g, ride: { ...ride, crew: Math.min(ride.crew, room) } });
        }}
      />
      <p>
        <button type="button" onClick={props.onRemove}>
          Remove foe vehicles {n}
        </button>
      </p>
    </fieldset>
  );
}
