import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import type { ChaseResult } from '../../game/cwn/wastes/road.ts';
import { checkBuild } from '../../game/cwn/wastes/rig-design.ts';
import {
  roadGangs,
  roadSkirmishBattle,
  roadSkirmishChase,
  roadSkirmishWorld,
  type RoadFoes,
} from '../../game/cwn/wastes/road-skirmish.ts';
import { builtSeats } from '../../game/cwn/wastes/rig-design.ts';
import { rigDesign, type RigDesign } from '../../game/cwn/wastes/world.ts';
import { roadScene, type ChaseScene } from '../../render/chase-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { play as playSound } from '../sound.ts';
import { ChaseScreen } from './ChaseScreen.tsx';
import { wastesCtx as ctx } from './data.ts';
import { OperatorPicks } from './OperatorPicks.tsx';
import { RigDesigner } from './RigDesigner.tsx';
import { FOE_MODELS, RoadFoesPicker } from './RoadFoesPicker.tsx';

type Chase = {
  w: WastesWorld;
  scene: ChaseScene;
  result: ChaseResult | null;
  caught: RoadFoes[];
};

const firstGang = (roadGangs(ctx)[0] as { foes: RoadFoes }).foes;

/**
 * A road skirmish (Sam's calls, 2026-11-29): the crew in a rig or car of their own design, with no
 * budget, against foe vehicles, opening on a chase or straight into the fight. Nothing is saved.
 */
export function RoadSkirmish(props: {
  operators: readonly Operator[];
  rng: Rng;
  onBattle: (b: Battle) => void;
}) {
  const { rng } = props;
  const [picked, setPicked] = useState<string[]>([]);
  const [design, setDesign] = useState<RigDesign>(() => rigDesign(ctx));
  const [groups, setGroups] = useState<RoadFoes[]>([{ ...firstGang, count: 2 }]);
  const [opening, setOpening] = useState<'chase' | 'fight'>('chase');
  const [band, setBand] = useState<'close' | 'far'>('close');
  const [chase, setChase] = useState<Chase | null>(null);
  const ops = props.operators.filter((o) => picked.includes(o.id));
  // A skirmish rig is built to its design, with no factory mods: the stock one seats 6, not 10.
  const limit = builtSeats(ctx, design);

  const fight = (w: WastesWorld, foes: readonly RoadFoes[], at: 'close' | 'far') => {
    setChase(null);
    props.onBattle(roadSkirmishBattle(ctx, w, foes, at, rng));
  };

  if (chase) {
    const { w, result } = chase;
    return (
      <ChaseScreen
        scene={chase.scene}
        result={result}
        foot={
          <div class="actions">
            {result === null && (
              <button type="button" class="create" onClick={() => fight(w, groups, band)}>
                Fight
              </button>
            )}
            {result === null && (
              <button
                type="button"
                onClick={() => {
                  const ran = roadSkirmishChase(ctx, w, groups, rng);
                  if (ran.caught.length === 0) playSound('win');
                  setChase({ ...chase, ...ran });
                }}
              >
                Run
              </button>
            )}
            {result !== null && chase.caught.length > 0 && (
              <button type="button" class="create" onClick={() => fight(w, chase.caught, 'close')}>
                Fight
              </button>
            )}
            {result !== null && chase.caught.length === 0 && (
              <p role="status">The rig gets away.</p>
            )}
            {result !== null && chase.caught.length === 0 && (
              <button type="button" onClick={() => setChase(null)}>
                New skirmish
              </button>
            )}
          </div>
        }
      />
    );
  }

  const rigProblem = checkBuild(ctx, design).problem;
  const foeProblem = groups.some((g) => checkBuild(ctx, g.ride, FOE_MODELS).problem !== null);
  return (
    <>
      <OperatorPicks operators={props.operators} picked={picked} onChange={setPicked} />
      {ops.length > limit && (
        <p class="error" role="alert">
          The rig carries {limit}.
        </p>
      )}
      <RigDesigner ctx={ctx} legend="Your rig" design={design} onChange={setDesign} />
      {groups.map((g, i) => (
        <RoadFoesPicker
          key={i}
          n={i + 1}
          group={g}
          onChange={(next) => setGroups(groups.map((x, j) => (j === i ? next : x)))}
          onRemove={() => setGroups(groups.filter((_, j) => j !== i))}
        />
      ))}
      <div class="actions">
        <button type="button" onClick={() => setGroups([...groups, { ...firstGang, count: 1 }])}>
          Add foe vehicles
        </button>
      </div>
      <Select
        label="Opening"
        value={opening}
        options={[
          { value: 'chase', label: 'A chase: run or fight' },
          { value: 'fight', label: 'Straight to the fight' },
        ]}
        onChange={(v) => v !== '' && setOpening(v as 'chase' | 'fight')}
      />
      <Select
        label="Starting range"
        value={band}
        options={[
          { value: 'close', label: 'Close (about 10 m)' },
          { value: 'far', label: 'Far (about 50 m)' },
        ]}
        onChange={(v) => v !== '' && setBand(v as 'close' | 'far')}
      />
      <p>
        <button
          type="button"
          class="create"
          disabled={
            ops.length === 0 ||
            ops.length > limit ||
            groups.length === 0 ||
            rigProblem !== null ||
            foeProblem
          }
          onClick={() => {
            const w = roadSkirmishWorld(ctx, ops, design, rng);
            if (opening === 'fight') fight(w, groups, band);
            else
              setChase({
                w,
                scene: roadScene(ctx, design, groups, band),
                result: null,
                caught: groups,
              });
          }}
        >
          Roll out
        </button>
      </p>
    </>
  );
}
