import { useEffect, useMemo, useState } from 'preact/hooks';
import { lampsOf, type Lamp } from '../../render/dungeon-lamps.ts';
import { darkness, type LightView } from '../../render/dungeon-light.ts';
import type { Panel } from '../../render/dungeon-panel.ts';
import { lightPortrait } from '../../render/encounter-light.ts';
import type { PortraitFigure } from '../../render/encounter-portrait.ts';
import { UPRIGHT } from '../../render/monster-art.ts';
import { FigureParts } from '../arena/Figure.tsx';

function usePortrait(id: string | undefined) {
  const [loaded, setLoaded] = useState<HTMLImageElement>();
  useEffect(() => {
    if (!id) return;
    const img = new Image();
    img.onload = () => setLoaded(img);
    img.src = `${import.meta.env.BASE_URL}art/${id}.png`;
    return () => {
      img.onload = null;
    };
  }, [id]);
  return loaded;
}

function standingArt(img: HTMLImageElement, foe: PortraitFigure, light: LightView, lamps: Lamp[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = foe.size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, foe.size, foe.size);
  const frame = ctx.getImageData(0, 0, foe.size, foe.size);
  const bottom = lightPortrait(frame.data, foe, light, lamps);
  ctx.putImageData(frame, 0, 0);
  return { url: canvas.toDataURL(), bottom };
}

function StandingFoe(props: {
  foe: PortraitFigure;
  light: LightView;
  lamps: Lamp[];
  pixel: boolean;
}) {
  const { foe, light, lamps } = props;
  const img = usePortrait(foe.portrait);
  const art = useMemo(
    () => img && standingArt(img, foe, light, lamps),
    [img, JSON.stringify([foe, light, lamps])],
  );
  const { size, x, y, motion } = foe;
  const flip =
    foe.figure.kind === 'monster' && UPRIGHT.has(foe.figure.shape) ? foe.light[0] > 0 : foe.mirror;
  const rise = motion === 'hover' ? Math.round(size * 0.29) : 0;
  return (
    <g class="foe" transform={`translate(${Math.round(x)} ${y + size})`}>
      {(!props.pixel || foe.campaign === 'chrome' || rise > 0) && (
        <>
          <ellipse
            cx={size / 2}
            cy={0}
            rx={size * 0.34}
            ry={size * 0.048}
            fill="#070509"
            opacity={rise ? 0.34 : 0.64}
          />
          <ellipse
            cx={size / 2}
            cy={0}
            rx={size * 0.21}
            ry={size * 0.025}
            fill="#070509"
            opacity={rise ? 0.2 : 0.68}
          />
        </>
      )}
      {art ? (
        <g transform={flip ? `translate(${size} 0) scale(-1 1)` : undefined}>
          <image
            class={`encounter-art ${motion}`}
            data-portrait={foe.portrait}
            href={art.url}
            y={-art.bottom - rise}
            width={size}
            height={size}
            style={{ animationDelay: `-${(x % 13) / 4}s` }}
          />
        </g>
      ) : (
        <svg
          y={(-size * 46) / 48}
          width={size}
          height={size}
          viewBox="0 0 48 48"
          opacity={1 - 0.65 * darkness(light, foe.depth)}
        >
          <FigureParts figure={foe.figure} down={false} light={foe.light} mirror={foe.mirror} />
        </svg>
      )}
    </g>
  );
}

export function EncounterFigures(props: {
  foes: PortraitFigure[];
  light: LightView;
  panels: Panel[];
  pixel?: boolean;
}) {
  const lamps = lampsOf(props.panels);
  return (
    <>
      {props.foes.map((foe) => (
        <StandingFoe
          key={`${foe.key}-${foe.portrait}`}
          foe={foe}
          light={props.light}
          lamps={lamps}
          pixel={!!props.pixel}
        />
      ))}
    </>
  );
}
