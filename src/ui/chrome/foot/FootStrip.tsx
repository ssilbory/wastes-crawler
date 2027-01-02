import { plateName } from '../../../render/chip-name.ts';
import type { Actor } from '../../../render/cwn-turn.ts';
import { isFinished } from '../../../render/cwn-turn.ts';
import { attackers } from '../../../render/foot/beats.ts';
import type { OperatorLook } from '../../../render/pixel/operator.ts';
import { EndingSoon } from '../DoneButton.tsx';
import { OperatorPortrait } from '../OperatorPortrait.tsx';
import { PickRow } from '../../PickRow.tsx';
import { ActingPips } from '../TurnRow.tsx';
import type { TurnFlow } from '../use-turn-flow.ts';
import type { Telling } from './use-replay.ts';

/** The crew to pick who acts from, each with their face and what they have left. */
export function FootStrip(props: {
  actors: readonly Actor[];
  /** What each goes by where there's little room. */
  shortOf: (id: string) => string;
  looks: ReadonlyMap<string, OperatorLook>;
  flow: TurnFlow;
  picked: string | null;
  onPick: (id: string) => void;
}) {
  const { actors, looks } = props;
  return (
    <div class="turn-row foot-strip">
      <PickRow
        label="Acting"
        of="operator"
        picked={props.picked}
        onPick={props.onPick}
        items={actors.map((a) => {
          const look = looks.get(a.id);
          return {
            key: a.id,
            name: a.name,
            short: props.shortOf(a.id),
            finished: isFinished(a, props.flow.done),
            icon: look && <OperatorPortrait look={look} />,
            more: <ActingPips actor={a} />,
          };
        })}
      />
      <EndingSoon ending={props.flow.ending} />
    </div>
  );
}

/** Who attacks in the turn being told, and whose attack it is now. */
export function TellingStrip(props: {
  told: Telling;
  nameOf: (id: string) => string;
  phone: boolean;
}) {
  const { beats, at } = props.told;
  const side = beats[at]?.side;
  const all = attackers(beats, at);
  const now = all.findIndex((a) => a.state === 'Acting');
  // The strip is read, not pressed: a long one keeps the attack being told in view.
  const most = props.phone ? 4 : 6;
  const first = Math.max(0, Math.min(now - 1, all.length - most));
  return (
    <ol class={`foot-strip foot-telling-strip foot-telling-${side}`} aria-hidden="true">
      {all.slice(first, first + most).map((a) => (
        <li key={a.id} class={`foot-turn-${a.state.toLowerCase()}`}>
          <b>{plateName(props.nameOf(a.id), props.phone ? 11 : 14)}</b> <small>{a.state}</small>
        </li>
      ))}
    </ol>
  );
}
