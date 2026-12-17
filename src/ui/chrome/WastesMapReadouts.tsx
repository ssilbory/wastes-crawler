import type { ComponentChildren } from 'preact';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { fittedTank, rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { wastesHexInfo } from '../../render/wastes-info.ts';
import { hexKey } from '../../rules/hex.ts';
import { dollars } from './data.ts';
import { Readouts } from './WastesReadouts.tsx';

/** Over the wastes map: where the rig is and is bound, the day, fuel, and stores. */
export function WastesMapReadouts(props: {
  ctx: WastesContext;
  world: WastesWorld;
  target: string;
  tabs: ComponentChildren;
}) {
  const { ctx, world } = props;
  const per = ctx.content.travel.stepsPerDay;
  const rigHp = rigStats(ctx, world).hp;
  return (
    <Readouts
      heading={`${viewOf(ctx.content, world.map).map.name}: day ${world.day}`}
      location={
        <span>
          {wastesHexInfo(ctx, world, world.position, []).title} ({hexKey(world.position)})
        </span>
      }
      target={props.target}
      status={
        <>
          <span>
            <span title="Eighths of the day left for driving">
              {per - world.steps}/{per} of the day left
            </span>
            {' · '}
            <span title="Fuel in the tank, and in jerrycans">
              Fuel {world.rig.fuel.toFixed(1)}/{fittedTank(ctx, world)} +{' '}
              {world.rig.spare.toFixed(1)}
            </span>
          </span>
          <span>
            <span class={world.rig.hp < rigHp / 2 ? 'hud-warn' : undefined}>
              Rig {world.rig.hp}/{rigHp}
            </span>
            {' · '}
            {world.stash.bullets} bullets · {world.stash.scrap} scrap ·{' '}
            {dollars(world.crew.reduce((s, o) => s + o.cash, 0))}
          </span>
        </>
      }
      tabs={props.tabs}
    />
  );
}
