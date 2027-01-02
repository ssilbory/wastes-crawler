import type { Guard, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dismissGuard } from '../../game/cwn/wastes/guards.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { guardNote } from '../../render/guard-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { lines } from '../ListDetail.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A hired guard in the crew list: their type, hit points, wage, and where they are. */
export function GuardText(props: { ctx: WastesContext; world: WastesWorld; guard: Guard }) {
  return <>{lines(guardNote(props.ctx, props.world, props.guard).lines)}</>;
}

/** Dismissing a guard, asked first, or why not now. */
export function GuardActions(props: {
  ctx: WastesContext;
  world: WastesWorld;
  guard: Guard;
  play: Play;
}) {
  const { guard: g } = props;
  const { problem } = guardNote(props.ctx, props.world, g);
  return (
    <>
      <ConfirmButton
        key={g.id}
        class="secondary"
        label={`Dismiss: ${g.name}`}
        confirm="Dismiss them, with nothing back for today’s wage"
        disabled={problem !== null}
        onConfirm={() => props.play((w) => dismissGuard(w, g.id))}
      >
        Dismiss
      </ConfirmButton>
      {problem && <span class="hint">{problem}</span>}
    </>
  );
}
