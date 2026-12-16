import type { activeDefenders } from '../../game/cwn/net/defenders.ts';
import { DEFENDER_ART } from '../../render/net-defenders.ts';
import type { NetEffect } from '../../render/net-fx.ts';
import { NetPulse } from './NetPulse.tsx';

/** The server's demons and its watchdog, each a button that targets it. */
export function NetDefenders(props: {
  defenders: ReturnType<typeof activeDefenders>;
  target: string;
  onTarget: (key: string) => void;
  effect: NetEffect | null;
  /** Counts the log, so that each hit plays afresh. */
  sequence: number;
}) {
  const { defenders, target, effect } = props;
  return (
    <section aria-label="Defenders">
      <ul class="net-defenders">
        {defenders.map((d) => (
          <li key={d.key}>
            <button
              type="button"
              class={d.human ? 'watchdog' : 'demon'}
              aria-pressed={target === d.key}
              onClick={() => props.onTarget(d.key)}
            >
              {effect?.defender === d.key && <NetPulse key={props.sequence} effect={effect} />}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {DEFENDER_ART.get(d.id)?.map(([fill, path]) => (
                  <path key={fill} fill={fill} d={path} />
                ))}
              </svg>
              <span class="net-profile">
                <strong>{d.name}</strong>
                <span>
                  HP {d.left}/{d.hp}
                </span>
                <span class="net-health" aria-hidden="true">
                  <span style={{ width: `${(100 * d.left) / d.hp}%` }} />
                </span>
                <span class="net-commands">
                  {!d.human && 'Demon · '}Skill +{d.skill} · {d.lines.join(', ')}
                </span>
              </span>
            </button>
          </li>
        ))}
        {defenders.length === 0 && <li>None up.</li>}
      </ul>
    </section>
  );
}
