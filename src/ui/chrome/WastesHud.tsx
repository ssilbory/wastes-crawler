import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { fittedTank, rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { dollars } from './data.ts';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';

/**
 * The bar across the top of the town and crew pages (Sam's call, phase 9b): the map and day, time
 * left, fuel, the rig, money, the crew, and the way between the map, the crew, and a town.
 */
export function WastesHud(props: {
  ctx: WastesContext;
  world: WastesWorld;
  screen: WastesScreen;
  town: string | null;
  onCreateOperator: (() => void) | null;
  onScreen: (s: WastesScreen) => void;
}) {
  const { ctx, world: w } = props;
  const per = ctx.content.travel.stepsPerDay;
  const hp = rigStats(ctx, w).hp;
  return (
    <section class="wastes-hud" aria-label="Status">
      <h1>
        {viewOf(ctx.content, w.map).map.name}: day {w.day}
      </h1>
      <span title="Eighths of the day left for driving">
        {per - w.steps}/{per} of the day left
      </span>
      <span title="Fuel in the tank, and in jerrycans">
        Fuel {w.rig.fuel.toFixed(1)}/{fittedTank(ctx, w)} + {w.rig.spare.toFixed(1)}
      </span>
      <span class={w.rig.hp < hp / 2 ? 'hud-warn' : undefined}>
        Rig {w.rig.hp}/{hp}
      </span>
      <span>
        {w.stash.bullets} bullets · {w.stash.scrap} scrap ·{' '}
        {dollars(w.crew.reduce((s, o) => s + o.cash, 0))}
      </span>
      <span class="hud-crew" aria-label="Crew">
        {w.crew.map((o) => {
          const frail = w.frail.some((f) => f.id === o.id);
          const sick = w.infected.includes(o.id);
          return (
            <span key={o.id} class={o.hp < o.maxHp / 2 || frail || sick ? 'hud-warn' : undefined}>
              {o.name} {o.hp}/{o.maxHp}
              {frail ? ' Frail' : ''}
              {sick ? ' Infected' : ''}
            </span>
          );
        })}
      </span>
      <WastesTabs
        crew={w.crew}
        screen={props.screen}
        town={props.town}
        onCreateOperator={props.onCreateOperator}
        onScreen={props.onScreen}
      />
    </section>
  );
}
