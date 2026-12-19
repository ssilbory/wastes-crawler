import { useLayoutEffect, useRef } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  fittedMods,
  rigDesign,
  rigStats,
  type WastesContext,
} from '../../game/cwn/wastes/world.ts';
import { BAY_HEIGHT, BAY_WIDTH } from '../../render/pixel/garage.ts';
import { rigPixels, type RigLook } from '../../render/pixel/rig.ts';
import { hpLevel } from '../../render/hp-level.ts';
import './rig-view.css';

export function InstalledRig({ ctx, world }: { ctx: WastesContext; world: WastesWorld }) {
  const { model, fittings } = rigDesign(ctx, world);
  const stats = rigStats(ctx, world);
  return (
    <RigView
      name={stats.name}
      look={{ model, fittings, mods: fittedMods(world), hp: world.rig.hp, maxHp: stats.hp }}
    />
  );
}

export function RigView({
  name,
  look,
  preview,
}: {
  name: string;
  look: RigLook;
  preview?: boolean;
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
    </figure>
  );
}
