import { useMemo } from 'preact/hooks';
import { CHASE_ART, type ChaseArt } from '../../render/chase-art.ts';
import { roadPath } from '../../render/hex-art.ts';
import { paperGrain } from '../../render/paper-grain.ts';
import type { WastesCell } from '../../render/wastes-view.ts';
import { Terrain } from './WastesTerrain.tsx';
import type { Hex } from '../../rules/hex.ts';
import { DriveMotion } from './DriveMotion.tsx';
import './wastes-chart.css';

const grit = paperGrain(48, 86, 12);

function Highway({ cells }: { cells: WastesCell[] }) {
  const d = roadPath(cells);
  return (
    <g fill="none" stroke-linecap="round">
      <path d={d} stroke="#663d34" stroke-width="10" transform="translate(0 1)" />
      <path d={d} stroke="#e8ad71" stroke-width="9" />
      <path d={d} stroke="#37323a" stroke-width="7.5" />
      <path d={d} stroke="#635052" stroke-width="6" stroke-dasharray="7 2 1 4" />
      <path d={d} stroke="#f9c762" stroke-width="1.1" stroke-dasharray="3 4" />
      {cells
        .filter((c) => c.road && !c.site)
        .map((c) => (
          <path
            key={c.key}
            transform={`translate(${c.cx} ${c.cy})`}
            stroke="#271f28"
            stroke-width=".8"
            d="M-3-3l2 1-1 2 3 2M-2 0h-2"
          />
        ))}
    </g>
  );
}

function Landmark({ kind }: { kind: WastesCell['siteKind'] }) {
  if (kind === 'gate')
    return (
      <g>
        <path
          fill="#1f2732"
          stroke="#16161e"
          stroke-width="2"
          d="M-11 7V-8h6v3H5v-3h6V7H4V0h-8v7z"
        />
        <path fill="#a7aca5" d="M-11-8h6v2h-6zM5-8h6v2H5zM-10-5h2V6h-2zM6-5h2V6H6zM-5-4H5v2H-5z" />
        <path fill="#ffad51" d="M-10-10h3v2h-3zM7-10h3v2H7zM-4 0h8v2h-8z" />
      </g>
    );
  if (kind === 'crawl')
    return (
      <g>
        <path fill="#211e2a" stroke="#241923" stroke-width="2" d="M-11 6V0l6-7H6l5 7v6z" />
        <path fill="#cf9a80" d="M-11 5V0l6-7H6l5 7H7L4-4h-8l-4 5v4z" />
        <path fill="#ff8261" d="M-5-1l5 3 5-3v3L0 5l-5-3z" />
        <path fill="#fff2c7" d="M-3-7h6v2h-6z" />
      </g>
    );
  return (
    <g>
      <path
        fill="#26232c"
        stroke="#31212b"
        stroke-width="2"
        d="M-11 6V0l5-4 4 3v-7l4-2 5 2v6h3v8z"
      />
      <path fill="#ffc971" d="M-12 0l6-5 6 5zM-2-8l4-3 6 3v2H-2zM-8 2h2v3h-2zM6 1h3v2H6z" />
      <path fill="#cf8063" d="M-2-6h9v3h-9zM-10 0h2v5h-2zM0-3h1v9H0zM5-3h1v9H5z" />
    </g>
  );
}

function Wreck() {
  return (
    <g>
      <path fill="#301f2a" d="M-10 4l1-6 3 1 2-4h6l3 5 4-3v8zM-7 4h4v3h-4z" />
      <path fill="#d35136" d="M-8 1H4l4-3v4H-8zM-5-1l2-3h4l2 3H1l-1-2h-2l-1 2z" />
      <path fill="#241b26" d="M7-10l5 7v4L9 3H5L2 1v-4z" />
      <path fill="#ffdf66" d="M7-8l3 6v2L8 1H6L4 0v-2z" />
    </g>
  );
}

function Rig({ art }: { art: ChaseArt }) {
  const v = CHASE_ART[art];
  const scale = art === 'bike' ? 0.43 : 0.26;
  return (
    <g class="chart-rig" data-chassis={art}>
      <path
        d="M-12-3v-4h5M7-7h5v4M12 3v4H7M-7 7h-5V3"
        stroke="#0c2431"
        stroke-width="3"
        fill="none"
      />
      <path
        d="M-12-3v-4h5M7-7h5v4M12 3v4H7M-7 7h-5V3"
        stroke="#85ffff"
        stroke-width="1.4"
        fill="none"
      />
      <g transform={`translate(0 5) scale(${scale})`}>
        <path d={v.body} fill="#29e3f1" stroke="#10202b" stroke-width="9" paint-order="stroke" />
        <path d={v.trim} fill="#edffff" />
        <path d={v.glass} fill="#133046" />
        <path d={v.wheels} fill="#101521" stroke="#baffff" stroke-width="2" />
      </g>
    </g>
  );
}

interface ChartProps {
  cells: WastesCell[];
  width: number;
  height: number;
  westUp: boolean;
}

/** Put a name below its site if the normal position would cover a nearby marker. */
function labelY(site: WastesCell, markers: WastesCell[], westUp: boolean) {
  if (site.party) return -15;
  const halfWidth = (site.site?.length ?? 0) * 3 + 13;
  let above = 0;
  let below = 0;
  for (const other of markers) {
    const x = westUp ? site.cy - other.cy : other.cx - site.cx;
    const y = westUp ? other.cx - site.cx : other.cy - site.cy;
    if (Math.abs(x) >= halfWidth || Math.abs(y) > 32 || y === 0) continue;
    if (other.party) return y < 0 ? 18 : -12;
    if (y < 0) above++;
    else below++;
  }
  return above > below ? 18 : -12;
}

export function WastesChart({ cells, width, height, westUp }: ChartProps) {
  const known = cells.filter((c) => c.glyph);
  const signature = known.map((c) => [c.key, c.glyph, c.road, c.site].join(':')).join('|');
  const land = useMemo(
    () => (
      <>
        <defs>
          <pattern id="wc-grit" width={grit.tile} height={grit.tile} patternUnits="userSpaceOnUse">
            <path fill="#170f17" opacity=".55" d={grit.specks} />
            <path fill="none" stroke="#ffda99" opacity=".26" stroke-width=".7" d={grit.fibres} />
          </pattern>
          <pattern id="wc-grid" width="54" height="31.177" patternUnits="userSpaceOnUse">
            <path
              stroke="#27323b"
              stroke-width=".6"
              fill="none"
              d="M0 15.59L9 0H27L36 15.59 27 31.18H9ZM36 15.59H54"
            />
            <path stroke="#3b4545" stroke-width=".8" d="M16 15.59h4M18 13.59v4" />
          </pattern>
        </defs>
        <rect fill="url(#wc-grid)" width={width} height={height} />
        <g class="chart-land">
          {known.map((c) => (
            <Terrain glyph={c.glyph} cell={c} key={c.key} />
          ))}
          <path fill="url(#wc-grit)" d={known.map((c) => 'M' + c.points + 'Z').join('')} />
          <Highway cells={known} />
        </g>
      </>
    ),
    [signature, width, height],
  );
  return (
    <g class="wastes-chart" pointer-events="none" aria-hidden="true">
      {land}
      {!westUp && (
        <g transform={`translate(${width - 31} 33)`}>
          <circle r="17" fill="#172027" stroke="#849493" />
          <path fill="#f29b53" d="M0-14L8 9 0 4-8 9z" />
          <path fill="#f7dfaf" d="M0-14V4l-8 5z" />
        </g>
      )}
    </g>
  );
}

export function WastesMarkers({
  cells,
  westUp,
  art,
  trail,
  onStop,
}: Pick<ChartProps, 'cells' | 'westUp'> & {
  art: ChaseArt;
  trail: Hex[] | null;
  onStop: () => void;
}) {
  const markers = cells.filter((c) => c.site || c.exit || c.wreck || c.party);
  markers.sort((a, b) => Number(a.party) - Number(b.party));
  return (
    <g pointer-events="none" aria-hidden="true">
      {markers.map((c) => {
        const shared = c.party && (c.site || c.exit || c.wreck);
        return (
          <g
            key={c.key}
            transform={`translate(${c.cx} ${c.cy}) rotate(${westUp ? -90 : 0})`}
            data-mark={c.key}
          >
            <g transform={shared ? 'translate(0 -5) scale(.74)' : undefined}>
              {c.site && <Landmark kind={c.siteKind} />}
              {c.wreck && (
                <g transform={c.exit ? 'translate(-5 0) scale(.7)' : undefined}>
                  <Wreck />
                </g>
              )}
              {c.exit && (
                <g
                  transform={`${c.wreck ? 'translate(7 0) scale(.7)' : ''} rotate(${c.col === 0 ? 180 : c.row === 0 ? -90 : 0})`}
                >
                  <path fill="#29222c" d="M-1-1h3v10h-3z" />
                  <path
                    fill="#fcbe59"
                    stroke="#251d28"
                    stroke-width="2"
                    d="M-10-7H5l5 5-5 5h-15z"
                  />
                  <path fill="#241d28" d="M-5-3h6v-2l5 3-5 3v-2h-6z" />
                </g>
              )}
            </g>
            {c.party && !trail && (
              <g transform={shared ? 'translate(0 7) scale(.88)' : undefined}>
                <Rig art={art} />
              </g>
            )}
            {c.site && (
              <text class="chart-name" y={labelY(c, markers, westUp)}>
                {c.site}
              </text>
            )}
          </g>
        );
      })}
      {trail && (
        <DriveMotion cells={cells} trail={trail} westUp={westUp} onStop={onStop}>
          <Rig art={art} />
        </DriveMotion>
      )}
    </g>
  );
}
