import type { ComponentChildren } from 'preact';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { hudVehicles } from '../../render/campaign-view.ts';
import { holdings } from '../../render/split-view.ts';
import { wastesHexInfo } from '../../render/wastes-info.ts';
import { hexKey } from '../../rules/hex.ts';
import { dollars } from './data.ts';
import { Readouts } from './WastesReadouts.tsx';

/** Over the wastes map: where the crew is and is bound, the day, fuel, and stores. */
export function WastesMapReadouts(props: {
  ctx: WastesContext;
  world: WastesWorld;
  target: string;
  /** The parked rig's button, while the crew is split. */
  parked: ComponentChildren;
  tabs: ComponentChildren;
}) {
  const { ctx, world } = props;
  const per = ctx.content.travel.stepsPerDay;
  const has = holdings(ctx, world);
  return (
    <Readouts
      heading={`${viewOf(ctx.content, world.map).map.name}: day ${world.day}`}
      location={
        <span>
          {wastesHexInfo(ctx, world, has.at, []).title} ({hexKey(has.at)})
        </span>
      }
      target={props.target}
      status={
        <>
          <span>
            <span title={`Eighths of the day left for ${has.foot ? 'walking' : 'driving'}`}>
              {per - world.steps}/{per} of the day left
            </span>
            {' · '}
            <span title={has.fuelTitle}>{has.fuel}</span>
          </span>
          <span>
            {hudVehicles(ctx, world).map((v) => (
              <span key={v.id}>
                <span class={v.hurt ? 'hud-warn' : undefined}>{v.text}</span>
                {' · '}
              </span>
            ))}
            {has.bullets} bullets · {has.scrap} scrap · {dollars(has.cash)}
          </span>
        </>
      }
      aside={props.parked}
      tabs={props.tabs}
    />
  );
}
