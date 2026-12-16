import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { NetEffect } from '../../render/net-fx.ts';

/** What the last action cost the hacker, floating off a number. */
function Loss(props: { points: number | undefined; shield?: boolean }) {
  return props.points ? (
    <span aria-hidden="true" class={props.shield ? 'net-loss shield' : 'net-loss'}>
      −{props.points}
    </span>
  ) : null;
}

/** The site and round, and how the hacker and the network stand. */
export function NetHead(props: {
  site: string;
  world: WastesWorld;
  hacker: WastesWorld['crew'][number];
  alerts: number;
  effect: NetEffect | null;
  /** Opens the log, where it has no room on the screen. */
  onLog: (() => void) | null;
}) {
  const { world, hacker: o, effect } = props;
  const s = world.net as NonNullable<WastesWorld['net']>;
  return (
    <div class="net-header">
      <h1 aria-label={`${props.site}: the network, round ${s.round}`}>
        {props.site} <span>Network · Round {s.round}</span>
      </h1>
      {props.onLog && (
        <button type="button" onClick={props.onLog}>
          Log
        </button>
      )}
      <div class="net-stats">
        <strong>{o.name}</strong>
        <span class="net-vital">
          HP {o.hp}/{o.maxHp}
          <Loss key={s.log.length} points={effect?.hp} />
        </span>
        <span class="net-vital">
          Shielding {s.shield}
          <Loss key={s.log.length} points={effect?.shield} shield />
        </span>
        <span>Access {world.access[o.id] ?? 0}</span>
        <span>{s.via}</span>
        <span>Main {s.main ? 'spent' : 'ready'}</span>
        <span>Move {s.move ? 'spent' : 'ready'}</span>
        {o.edges.includes('hacker') && <span>Free Main {s.free ? 'spent' : 'ready'}</span>}
        {props.alerts > 0 && <b>{props.alerts >= 2 ? 'NETWORK ALERTED' : 'One alert'}</b>}
        {s.outUntil !== null && <b>OUT COLD</b>}
      </div>
    </div>
  );
}
