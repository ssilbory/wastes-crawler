import type { ComponentChildren } from 'preact';
import type { ChaseResult } from '../../game/cwn/wastes/road.ts';
import { CHASE_ART } from '../../render/chase-art.ts';
import { chaseStrip, type ChaseScene } from '../../render/chase-view.ts';
import { Pages } from '../Pages.tsx';
import './chase.css';
import { RoadWake, VehicleArt } from './VehicleArt.tsx';

/**
 * The chase screen (Sam's call, phase 9d): a side-scrolling road with the rig fleeing right and
 * each pursuer behind it by range band; after the dice, the lost fall away and the rest close in.
 * Who they are comes as children; the orders (Run, Fight) stand in the map's row of actions.
 */
export function ChaseScreen(props: {
  scene: ChaseScene;
  result: ChaseResult | null;
  children?: ComponentChildren;
  /** The orders, where the host has no row of its own for them. */
  foot?: ComponentChildren;
}) {
  const strip = chaseStrip(props.scene, props.result);
  const { width, height, roadTop, roadBottom } = strip;
  return (
    <section class="chase-screen" aria-label="Chase">
      <svg
        class="chase-strip"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={strip.lines.join(' ') || 'The chase'}
      >
        <rect class="chase-sky" x={0} y={0} width={width} height={roadTop} />
        <rect class="chase-ground" x={0} y={roadTop} width={width} height={height - roadTop} />
        <rect
          class="chase-road"
          x={0}
          y={roadTop + 6}
          width={width}
          height={roadBottom - roadTop - 12}
        />
        <line class="chase-dashes" x1={0} x2={width} y1={strip.divider} y2={strip.divider} />
        <line class="chase-posts" x1={0} x2={width} y1={roadTop + 2} y2={roadTop + 2} />
        {strip.cars.map((c) => {
          const art = CHASE_ART[c.art];
          return (
            <g
              key={c.key}
              class={`chase-car chase-${c.state}`}
              style={{ transform: `translate(${c.x}px, ${c.y}px)` }}
            >
              <RoadWake art={c.art} braking={c.state === 'lost'} />
              <VehicleArt art={c.art} />
              <text y={art.top - 7}>{c.label}</text>
              {c.roll !== null && (
                <text class="chase-roll" y={16}>
                  {c.roll}: {c.state === 'caught' ? 'caught up' : 'lost'}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <Pages label="How the chase goes" foot={props.foot}>
        <ul class="chase-lines">
          {strip.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {props.children}
      </Pages>
    </section>
  );
}
