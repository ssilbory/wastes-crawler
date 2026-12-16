import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import './net-map.css';
import { NET_ICONS } from '../../render/net-icons.ts';
import type { MapNode } from '../../render/net-map.ts';
import type { NetEffect } from '../../render/net-fx.ts';
import { Pager } from '../Pager.tsx';
import { Popup } from '../Popup.tsx';
import { NetPulse } from './NetPulse.tsx';

function Barrier({ node, breach }: { node: MapNode; breach: boolean }) {
  const closed = node.barrierState === 'closed';
  return (
    <svg
      aria-hidden="true"
      class={`net-lock ${node.barrierState}`}
      viewBox="0 0 16 16"
      style={{ left: node.x < 50 ? '32%' : '68%', top: `${node.y}%` }}
    >
      <path
        fill="currentColor"
        d={
          closed ? 'M3 7V3h2V1h6v2h2v4h1v8H2V7zm2 0h6V3H5z' : 'M3 7V3h2V1h6v2h2v2h-2V3H5v4h9v8H2V7z'
        }
        fill-rule="evenodd"
      />
      <path fill="#081923" d="M7 9h2v4H7z" />
      {breach && (
        <path
          class="net-shards"
          fill="currentColor"
          d="M7 -5h2v4H7zM7 17h2v4H7zM-5 7h4v2h-4zM17 7h4v2h-4zM-2 -2h3v3h-3zM15 -2h3v3h-3zM-2 15h3v3h-3zM15 15h3v3h-3z"
        />
      )}
    </svg>
  );
}

function Terminal({
  node,
  effect,
  sequence,
  selected,
  pick,
}: {
  node: MapNode;
  effect: NetEffect | null;
  sequence: number;
  selected: boolean;
  pick: () => void;
}) {
  const label = [
    node.name,
    node.here && 'you are here',
    node.barrierState && `barrier ${node.barrierState}`,
    node.status,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <button
      type="button"
      class={`net-node ${node.kind}`}
      aria-current={node.here ? 'location' : undefined}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={pick}
      style={{ left: `${node.x}%`, top: `${node.y}%` }}
    >
      {node.here && <span class="net-avatar">▶ YOU</span>}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {NET_ICONS[node.kind].map(([fill, d]) => (
          <path key={d} fill={fill} d={d} />
        ))}
      </svg>
      <span>{node.kind}</span>
      {node.location && <small>{node.location}</small>}
      {node.status && <span class="net-state" />}
      {effect && <NetPulse key={sequence} effect={effect} />}
    </button>
  );
}

interface Props {
  nodes: MapNode[];
  moveResult: ComponentChildren;
  effect: NetEffect | null;
  sequence: number;
  target: string;
  defender: string | undefined;
  select: (key: string) => void;
  move: (key: string) => void;
  detail: (node: MapNode) => string;
  wireless: boolean;
  level: number;
  error: string | null;
}

export function NetMap({
  nodes,
  moveResult,
  effect,
  sequence,
  target,
  defender,
  select,
  move,
  detail,
  wireless,
  level,
  error,
}: Props) {
  const current = nodes.find((n) => n.here);
  const breach = effect?.kind === 'breach' && nodes.find((n) => n.key === effect.node);
  const selected = nodes.find((n) => n.key === target);
  const [listing, setListing] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const previous = useRef(current?.key);
  useLayoutEffect(() => {
    // Move here disappears after a successful move. Keep keyboard focus on the destination.
    if (previous.current !== current?.key)
      board.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus();
    previous.current = current?.key;
  }, [current?.key]);
  const rows = Math.ceil((nodes.length - 1) / 2);
  return (
    <section class="net-map" aria-label="Network nodes">
      <div class="net-map-head">
        <h2>Nodes · L{level + 1}</h2>
        <span>▶ {current?.name}</span>
        <button type="button" onClick={() => setListing(true)}>
          Node list ({nodes.length})
        </button>
      </div>
      <div ref={board} class="net-board" style={{ '--rows': Math.max(2, rows) }}>
        <svg class="net-traces" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          {nodes
            .filter((n) => n.trace)
            .map((n) => (
              <path
                key={n.key}
                d={n.trace}
                vector-effect="non-scaling-stroke"
                class={
                  n.barrierState === 'closed'
                    ? 'blocked'
                    : n.here
                      ? 'occupied'
                      : n.key === target
                        ? 'picked'
                        : ''
                }
              />
            ))}
          {breach && <path key={sequence} class="net-packet" d={breach.trace} pathLength={100} />}
        </svg>
        {nodes.map(
          (n) => n.barrierState && <Barrier key={`lock-${n.key}`} node={n} breach={breach === n} />,
        )}
        {nodes.map((n) => (
          <Terminal
            key={n.key}
            node={n}
            effect={effect?.node === n.key ? effect : null}
            sequence={sequence}
            selected={target === n.key}
            pick={() => select(n.key)}
          />
        ))}
      </div>
      <div class="net-pick">
        <div aria-live="polite">
          {selected ? (
            <>
              <small>Target</small>
              <strong>{selected.name}</strong>
              {detail(selected)}
            </>
          ) : defender ? (
            <>
              <small>Server defender</small>
              <strong>{defender}</strong>
            </>
          ) : (
            'Select a node to target it.'
          )}
          {error && (
            <p role="alert" class="error">
              {error}
            </p>
          )}
        </div>
        {selected &&
          !selected.here &&
          (wireless ? (
            <span>Wireless · no movement</span>
          ) : (
            <button type="button" onClick={() => move(selected.key)}>
              Move here
            </button>
          ))}
      </div>
      <div role="status" aria-label="Move result" class="net-result">
        {moveResult}
      </div>
      {listing && (
        <Popup size="screen" label="Nodes" title="Nodes" onClose={() => setListing(false)}>
          <Pager
            label="Nodes"
            items={nodes}
            keyOf={(n) => n.key}
            row={(n) => `${n.here ? '▶ ' : ''}${n.name}${detail(n)}`}
            selected={target}
            onSelect={(key) => {
              select(key);
              setListing(false);
            }}
          />
        </Popup>
      )}
    </section>
  );
}
