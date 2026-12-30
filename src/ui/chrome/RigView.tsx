import { useLayoutEffect, useRef } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  fittedOf,
  hostOf,
  hostStats,
  loadoutOf,
  type VehicleRef,
} from '../../game/cwn/wastes/chassis.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { BAY_HEIGHT, BAY_WIDTH } from '../../render/pixel/garage.ts';
import { rigPixels, type RigLook } from '../../render/pixel/rig.ts';
import { hpLevel } from '../../render/hp-level.ts';
import './rig-view.css';

/** The rig or a kept vehicle as it stands, with a line under it if given. */
export function InstalledVehicle(props: {
  ctx: WastesContext;
  world: WastesWorld;
  target?: VehicleRef;
  detail?: string;
}) {
  const { ctx, world, target = 'rig', detail } = props;
  const { model, fittings } = loadoutOf(ctx, world, target);
  const stats = hostStats(ctx, world, target);
  const h = hostOf(world, target);
  const look = { model, fittings, mods: fittedOf(h), hp: h.hp, maxHp: stats.hp };
  return <RigView name={stats.name} look={look} detail={detail} />;
}

export function RigView({
  name,
  look,
  preview,
  detail,
}: {
  name: string;
  look: RigLook;
  preview?: boolean;
  detail?: string | undefined;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const percent = Math.min(100, (100 * look.hp) / look.maxHp);
  useLayoutEffect(() => {
    canvas.current
      ?.getContext('2d')
      ?.putImageData(new ImageData(rigPixels(look), BAY_WIDTH, BAY_HEIGHT), 0, 0);
  }, [JSON.stringify(look)]);
  return (
    <figure class="rig-view">
      <canvas
        ref={canvas}
        width={BAY_WIDTH}
        height={BAY_HEIGHT}
        role="img"
        aria-label={`${name} side view`}
      />
      {!preview && (
        <figcaption>
          <span>Hit points</span>
          <span class={`hp-bar ${hpLevel(percent)}`} aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </span>
          <strong>
            {look.hp}/{look.maxHp}
          </strong>
        </figcaption>
      )}
      {detail && <p class="rig-view-detail">{detail}</p>}
    </figure>
  );
}
