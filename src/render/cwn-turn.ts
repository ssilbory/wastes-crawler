// Whose go it is in a Chrome Wastes fight, and whether the crew's turn is over (Sam's ask,
// 2026-12-25). Pure: `done` lists the operators the player has finished with this round, which is
// the screen's to keep and no rule.
import { whyNot, type Action } from '../game/cwn/combat/actions.ts';
import { roadExit } from '../game/cwn/combat/driving.ts';
import { DRONE_VERBS } from '../game/cwn/combat/hacking.ts';
import type { Battle, Combatant } from '../game/cwn/combat/types.ts';
import { commandsFor, targets } from './cwn-commands.ts';

type Done = readonly string[];

/** An operator of the crew who can still act, and what they have left this turn. */
export interface Actor {
  id: string;
  name: string;
  main: boolean;
  move: boolean;
  /** A Main action left, or a driver's stunt (vendor/cwn-srd/ 2.4.8), whose Main goes to the wheel. */
  ready: boolean;
}

/** A driver with their stunt unspent and any order at the wheel open; none is with a stalled engine. */
const canDrive = (b: Battle, c: Combatant): boolean =>
  c.driving &&
  !c.stunt &&
  targets(b).some((t) => commandsFor(b, c, t).some((x) => x.group === 'Drive' && x.why === null));

const crew = (b: Battle) =>
  b.combatants.filter((c) => c.side === 'party' && c.kind === 'operator' && c.status === 'up');

export const actorsOf = (b: Battle): Actor[] =>
  crew(b).map((c) => ({
    id: c.id,
    name: c.name,
    main: !c.mainUsed,
    move: !c.moveUsed,
    ready: !c.mainUsed || canDrive(b, c),
  }));

/** Whether an operator holds the turn up no longer: Done, or out of what `ready` counts. */
export const isFinished = (a: Pick<Actor, 'id' | 'ready'>, done: Done): boolean =>
  !a.ready || done.includes(a.id);

/** Who acts: the one picked, while they're still up; else the first who isn't finished. */
export function whoActs(b: Battle, picked: string | null, done: Done = []): string | null {
  const actors = actorsOf(b);
  return (
    (actors.find((a) => a.id === picked) ?? actors.find((a) => !isFinished(a, done)) ?? actors[0])
      ?.id ?? null
  );
}

/** Who acts after an order or Done: the same operator until they finish, then the next who hasn't. */
export function nextActor(b: Battle, current: string, done: Done = []): string {
  const actors = actorsOf(b);
  const at = actors.findIndex((a) => a.id === current);
  const order = [...actors.slice(Math.max(0, at)), ...actors.slice(0, Math.max(0, at))];
  return order.find((a) => !isFinished(a, done))?.id ?? current;
}

/** Whether any order at all is open to an operator: a Move, a reload, or a power that needs none. */
export function canStillAct(b: Battle, c: Combatant): boolean {
  if (!c.mainUsed || canDrive(b, c)) return true;
  if (commandsFor(b, c, targets(b)[0]).some((x) => x.why === null)) return true;
  const free: Action[] = [
    { kind: 'gang-attack', actor: c.id },
    ...b.combatants.map((t): Action => ({
      kind: t.side === c.side ? 'shield' : 'mark',
      actor: c.id,
      target: t.id,
    })),
    { kind: 'reflexes', actor: c.id },
    { kind: 'hasten', actor: c.id },
    { kind: 'conjure', actor: c.id, blade: 0 },
    ...b.combatants
      .filter((t) => t.hackable && t.side !== c.side)
      .flatMap((t) =>
        DRONE_VERBS.map((verb): Action => ({
          kind: 'hack',
          actor: c.id,
          verb,
          target: t.id,
          free: true,
        })),
      ),
  ];
  return free.some((a) => whyNot(b, a) === null);
}

/**
 * Whether the crew's turn is over. `open`: someone isn't finished, or there is no operator to
 * finish. `now`: no one can do anything more. `soon`: everyone is finished, but someone could.
 */
export function turnEnd(b: Battle, done: Done): 'open' | 'soon' | 'now' {
  const actors = actorsOf(b);
  if (b.winner || b.turn !== 'party' || roadExit(b)) return 'open';
  if (actors.length === 0 || actors.some((a) => !isFinished(a, done))) return 'open';
  return crew(b).some((c) => canStillAct(b, c)) ? 'soon' : 'now';
}
